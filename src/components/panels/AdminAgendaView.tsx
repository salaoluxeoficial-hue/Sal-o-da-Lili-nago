import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Scissors,
  Plus,
  Search,
  DollarSign,
  CalendarDays,
  X,
  RefreshCw,
  BookmarkPlus,
  AlertCircle,
} from 'lucide-react';
import {
  AdminRoute,
  Appointment,
  BookingWaitlistItem,
} from '../../types/salon';
import {
  formatISODateBR,
  getTodayISODate,
  getWeekdayLabel,
  hasAppointmentTimeConflict,
  normalizeAppointmentDateISO,
  toISODate,
} from '../../utils/bookingUtils';
import { AvatarWithFallback } from '../AvatarWithFallback';

interface AdminAgendaViewProps {
  appointments: Appointment[];
  waitlistItems?: BookingWaitlistItem[];
  onOpenNewAppointment: () => void;
  onUpdateAppointmentStatus: (id: string, newStatus: Appointment['status']) => void;
  onRescheduleAppointment?: (
    id: string,
    payload: { date: string; dateISO: string; time: string; professional: string }
  ) => void;
  onAddWaitlistItem?: (
    item: Omit<BookingWaitlistItem, 'id' | 'createdAt' | 'status'>
  ) => Promise<{ ok: boolean; message: string }>;
  onRemoveWaitlistItem?: (id: string) => void;
  onFitWaitlistItem?: (item: BookingWaitlistItem) => void;
  professionals?: string[];
  serviceNames?: string[];
  onNavigateAdmin: (route: AdminRoute) => void;
}

const TIME_SLOTS = [
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
];

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const AdminAgendaView: React.FC<AdminAgendaViewProps> = ({
  appointments,
  waitlistItems = [],
  onOpenNewAppointment,
  onUpdateAppointmentStatus,
  onRescheduleAppointment,
  onAddWaitlistItem,
  onRemoveWaitlistItem,
  onFitWaitlistItem,
  professionals = [],
  serviceNames = [],
  onNavigateAdmin,
}) => {
  const todayISO = useMemo(() => getTodayISODate(), []);
  const now = useMemo(() => new Date(), []);

  const [viewMode, setViewMode] = useState<'lista' | 'dia' | 'semana' | 'mes'>('lista');
  const [selectedDayISO, setSelectedDayISO] = useState<string>(todayISO);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'todos' | 'Confirmado' | 'Em Andamento' | 'Concluído' | 'Cancelado'
  >('todos');
  const [dateFilter, setDateFilter] = useState<'todos' | 'hoje'>('todos');

  // Re-scheduling modal state
  const [reschedulingApp, setReschedulingApp] = useState<Appointment | null>(null);
  const [rescheduleDateISO, setRescheduleDateISO] = useState<string>(todayISO);
  const [rescheduleTime, setRescheduleTime] = useState<string>('15:00');
  const [rescheduleProf, setRescheduleProf] = useState<string>(professionals[0] ?? '');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  // Add to waitlist form
  const [showAddWaiting, setShowAddWaiting] = useState(false);
  const [newWaitClient, setNewWaitClient] = useState('');
  const [newWaitPhone, setNewWaitPhone] = useState('');
  const [newWaitService, setNewWaitService] = useState(serviceNames[0] ?? '');
  const [newWaitProf, setNewWaitProf] = useState(professionals[0] ?? '');
  const [newWaitDateISO, setNewWaitDateISO] = useState(todayISO);
  const [newWaitPref, setNewWaitPref] = useState('Qualquer horário');
  const [waitlistFeedback, setWaitlistFeedback] = useState<string | null>(null);

  const activeWaitlist = useMemo(
    () => waitlistItems.filter((w) => w.status === 'Aguardando'),
    [waitlistItems]
  );

  const filteredAppointments = useMemo(
    () =>
      appointments.filter((app) => {
        const matchesSearch =
          app.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
          app.service.toLowerCase().includes(searchQuery.toLowerCase()) ||
          app.professional.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStatus = statusFilter === 'todos' || app.status === statusFilter;
        const normISO = normalizeAppointmentDateISO(app);
        const matchesDate = dateFilter === 'todos' || normISO === todayISO;
        return matchesSearch && matchesStatus && matchesDate;
      }),
    [appointments, searchQuery, statusFilter, dateFilter, todayISO]
  );

  const countConfirmados = appointments.filter((a) => a.status === 'Confirmado').length;
  const countEmAndamento = appointments.filter((a) => a.status === 'Em Andamento').length;
  const countConcluidos = appointments.filter((a) => a.status === 'Concluído').length;

  // Dynamic 7-day week columns computed from today's Monday
  const weekColumns = useMemo(() => {
    const base = new Date();
    const dayOfWeek = base.getDay(); // 0=Sun..6=Sat
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + mondayOffset);
    const fullNames = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

    return Array.from({ length: 7 }).map((_, idx) => {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const iso = toISODate(dt.getFullYear(), dt.getMonth(), dt.getDate());
      const count = appointments.filter(
        (a) => a.status !== 'Cancelado' && normalizeAppointmentDateISO(a) === iso
      ).length;
      return {
        day: fullNames[idx],
        dateLabel: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
        iso,
        count,
      };
    });
  }, [appointments]);

  // Dynamic current month calendar cells computed from real appointments
  const monthGrid = useMemo(() => {
    const y = now.getFullYear();
    const m = now.getMonth();
    const firstWeekday = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    const cells: Array<{
      day: number | null;
      dateISO?: string;
      count: number;
      isToday: boolean;
    }> = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, count: 0, isToday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateISO = toISODate(y, m, d);
      const count = appointments.filter(
        (a) => a.status !== 'Cancelado' && normalizeAppointmentDateISO(a) === dateISO
      ).length;
      cells.push({
        day: d,
        dateISO,
        count,
        isToday: dateISO === todayISO,
      });
    }
    return {
      title: `${MONTH_NAMES[m]} de ${y}`,
      cells,
    };
  }, [now, appointments, todayISO]);

  const handleOpenReschedule = (app: Appointment) => {
    setReschedulingApp(app);
    const normISO = normalizeAppointmentDateISO(app);
    setRescheduleDateISO(normISO && normISO >= todayISO ? normISO : todayISO);
    setRescheduleTime(app.time || '14:00');
    setRescheduleProf(app.professional || professionals[0] || '');
    setRescheduleError(null);
  };

  const handleConfirmReschedule = () => {
    if (!reschedulingApp) return;
    if (!rescheduleDateISO || rescheduleDateISO < todayISO) {
      setRescheduleError('Escolha uma data válida a partir de hoje.');
      return;
    }
    if (!rescheduleProf.trim()) {
      setRescheduleError('Selecione uma profissional.');
      return;
    }

    const conflict = hasAppointmentTimeConflict({
      appointments,
      professionalName: rescheduleProf,
      dateISO: rescheduleDateISO,
      time: rescheduleTime,
      durationMinutes: reschedulingApp.durationMinutes ?? 60,
      ignoreAppointmentId: reschedulingApp.id,
    });

    if (conflict) {
      setRescheduleError(
        `${rescheduleProf} já possui outro atendimento neste horário em ${formatISODateBR(rescheduleDateISO)}.`
      );
      return;
    }

    if (onRescheduleAppointment) {
      onRescheduleAppointment(reschedulingApp.id, {
        date:
          rescheduleDateISO === todayISO
            ? 'Hoje'
            : formatISODateBR(rescheduleDateISO),
        dateISO: rescheduleDateISO,
        time: rescheduleTime,
        professional: rescheduleProf,
      });
    }
    setReschedulingApp(null);
  };

  const handleAddWaitingClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWaitClient.trim()) return;

    if (onAddWaitlistItem) {
      const res = await onAddWaitlistItem({
        clientName: newWaitClient.trim(),
        clientPhone: newWaitPhone.trim() || 'Não informado',
        serviceName: newWaitService.trim() || 'Atendimento geral',
        professionalName: newWaitProf || professionals[0] || 'Qualquer profissional',
        desiredDateISO: newWaitDateISO || todayISO,
        desiredTimeRange: newWaitPref.trim() || 'Qualquer horário',
      });
      setWaitlistFeedback(res.message);
      if (!res.ok) return;
    }

    setNewWaitClient('');
    setNewWaitPhone('');
    setShowAddWaiting(false);
  };

  const profOptions = useMemo(() => {
    const names = new Set<string>(professionals);
    appointments.forEach((a) => {
      if (a.professional) names.add(a.professional);
    });
    return Array.from(names);
  }, [professionals, appointments]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* TOP HEADER & ACTION BAR */}
      <div className="bg-gradient-to-r from-zinc-900/90 via-zinc-900/50 to-zinc-950 p-6 rounded-2xl border border-[#e5c484]/30 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] text-xs font-semibold uppercase tracking-wider mb-2">
            <Calendar className="w-3.5 h-3.5" />
            <span>Módulo Oficial de Agendamentos</span>
          </div>
          <h2 className="font-serif text-2xl text-white tracking-wide">
            Agenda Executiva & Horários do Salão
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-xl">
            Gerencie os atendimentos em tempo real, calendários por dia, semana ou mês, reagendamentos e fila de encaixes do Salão da Lili.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewAppointment}
          className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black font-semibold text-xs px-5 py-3 rounded-xl transition-all shadow-lg shadow-amber-500/20 active:scale-95 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Agendamento</span>
        </button>
      </div>

      {/* SUMMARY STATS TILES */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-zinc-900/60 border border-zinc-800 p-4 rounded-xl">
          <span className="text-xs text-zinc-400">Total de Atendimentos</span>
          <p className="font-serif text-2xl text-white mt-1 tabular-nums">{appointments.length}</p>
        </div>
        <div className="bg-zinc-900/60 border border-blue-500/20 p-4 rounded-xl">
          <span className="text-xs text-blue-300">Confirmados</span>
          <p className="font-serif text-2xl text-blue-400 mt-1 tabular-nums">{countConfirmados}</p>
        </div>
        <div className="bg-zinc-900/60 border border-amber-500/20 p-4 rounded-xl">
          <span className="text-xs text-amber-300">Em Atendimento</span>
          <p className="font-serif text-2xl text-amber-400 mt-1 tabular-nums">{countEmAndamento}</p>
        </div>
        <div className="bg-zinc-900/60 border border-emerald-500/20 p-4 rounded-xl">
          <span className="text-xs text-emerald-300">Concluídos</span>
          <p className="font-serif text-2xl text-emerald-400 mt-1 tabular-nums">{countConcluidos}</p>
        </div>
      </div>

      {/* VIEW MODES TOOLBAR & SEARCH */}
      <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 flex flex-col lg:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 self-start lg:self-auto">
          {(['lista', 'dia', 'semana', 'mes'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === mode
                  ? 'bg-gradient-to-r from-[#e5c484] to-amber-500 text-black shadow-md shadow-amber-500/20'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {mode === 'lista' && 'Visualização Lista'}
              {mode === 'dia' && 'Visão por Dia'}
              {mode === 'semana' && 'Visão Semanal'}
              {mode === 'mes' && 'Calendário Mensal'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar cliente ou serviço..."
              className="w-full pl-10 pr-4 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setDateFilter((prev) => (prev === 'todos' ? 'hoje' : 'todos'))}
            className={`px-3 py-2 rounded-xl text-xs border cursor-pointer ${
              dateFilter === 'hoje'
                ? 'bg-[#e5c484]/20 border-[#e5c484]/50 text-[#e5c484]'
                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {dateFilter === 'hoje' ? 'Somente Hoje' : 'Todas as Datas'}
          </button>

          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs overflow-x-auto">
            {(['todos', 'Confirmado', 'Em Andamento', 'Concluído', 'Cancelado'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg transition-all capitalize cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-amber-500 text-black font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: VISÃO POR DIA (MULTIPLE SIMULTANEOUS APPOINTMENTS PER HOUR) */}
      {viewMode === 'dia' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
            <h3 className="font-serif text-base text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#e5c484]" />
              <span>
                Grade Horária de {formatISODateBR(selectedDayISO)} ({getWeekdayLabel(selectedDayISO)})
              </span>
            </h3>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={selectedDayISO}
                onChange={(e) => setSelectedDayISO(e.target.value || todayISO)}
                className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-[#e5c484]"
              />
            </div>
          </div>

          <div className="space-y-3">
            {TIME_SLOTS.map((slot) => {
              const appsAtSlot = appointments.filter(
                (a) =>
                  a.status !== 'Cancelado' &&
                  normalizeAppointmentDateISO(a) === selectedDayISO &&
                  a.time.startsWith(slot.slice(0, 2))
              );

              return (
                <div
                  key={slot}
                  className={`p-4 rounded-xl border transition-all space-y-3 ${
                    appsAtSlot.length > 0
                      ? 'bg-zinc-950/80 border-[#e5c484]/40'
                      : 'bg-zinc-950/40 border-zinc-800/60 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-[#e5c484] bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-800">
                        {slot}
                      </span>
                      {appsAtSlot.length === 0 ? (
                        <span className="text-xs text-zinc-500 italic">
                          Horário livre para agendamento ou encaixe
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-400">
                          {appsAtSlot.length} atendimento{appsAtSlot.length > 1 ? 's' : ''} neste horário
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onOpenNewAppointment}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-[#e5c484]/40 text-xs text-zinc-300 hover:text-white cursor-pointer"
                    >
                      + Encaixar
                    </button>
                  </div>

                  {appsAtSlot.length > 0 && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {appsAtSlot.map((app) => (
                        <div
                          key={app.id}
                          className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <AvatarWithFallback src={app.avatar} alt={app.client} sizeClass="w-9 h-9" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-semibold text-white truncate">{app.client}</h4>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                    app.status === 'Confirmado'
                                      ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                      : app.status === 'Em Andamento'
                                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  }`}
                                >
                                  {app.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#e5c484] truncate">{app.service}</p>
                              <p className="text-[10px] text-zinc-400 truncate">
                                Profissional: {app.professional} · {app.time}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenReschedule(app)}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-[11px] text-[#e5c484] cursor-pointer"
                            >
                              Reagendar
                            </button>
                            {app.status !== 'Concluído' && (
                              <button
                                type="button"
                                onClick={() => onUpdateAppointmentStatus(app.id, 'Concluído')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] cursor-pointer"
                              >
                                Concluir
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: VISÃO SEMANAL (REAL APPOINTMENTS DATA) */}
      {viewMode === 'semana' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
            <h3 className="font-serif text-base text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#e5c484]" />
              <span>Visão Semanal de Atendimentos</span>
            </h3>
            <span className="text-xs text-[#b8a394]">Semana Vigente</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {weekColumns.map((col) => (
              <div
                key={col.iso}
                className={`bg-zinc-950 p-4 rounded-xl border space-y-3 flex flex-col justify-between ${
                  col.iso === todayISO ? 'border-[#e5c484]/60' : 'border-zinc-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{col.day}</span>
                    <span className="text-[10px] text-zinc-500 font-mono">{col.dateLabel}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDayISO(col.iso);
                      setViewMode('dia');
                    }}
                    className="w-full mt-2 text-center py-4 bg-zinc-900/50 hover:bg-zinc-900 rounded-lg border border-zinc-800/60 cursor-pointer"
                  >
                    <span className="font-serif text-2xl font-bold text-[#e5c484] tabular-nums">
                      {col.count}
                    </span>
                    <span className="text-[10px] text-zinc-400 block mt-1">agendamentos</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenNewAppointment}
                  className="w-full py-1.5 bg-zinc-900 hover:bg-zinc-800 text-[#e5c484] text-[11px] rounded-lg border border-zinc-800 hover:border-[#e5c484]/40 transition-colors cursor-pointer"
                >
                  Novo Horário
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW MODE 3: CALENDÁRIO MENSAL (REAL APPOINTMENTS DATA) */}
      {viewMode === 'mes' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
            <h3 className="font-serif text-base text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#e5c484]" />
              <span>Calendário Operacional do Mês</span>
            </h3>
            <span className="text-xs text-[#b8a394]">{monthGrid.title}</span>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
              <div key={d} className="p-2 text-zinc-500 font-semibold text-[11px]">
                {d}
              </div>
            ))}
            {monthGrid.cells.map((cell, i) => (
              <button
                key={cell.dateISO ?? `empty-${i}`}
                type="button"
                disabled={!cell.day}
                onClick={() => {
                  if (cell.dateISO) {
                    setSelectedDayISO(cell.dateISO);
                    setViewMode('dia');
                  }
                }}
                className={`min-h-[64px] p-2 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                  !cell.day
                    ? 'bg-zinc-950/20 border-transparent text-zinc-800 cursor-default'
                    : cell.isToday
                    ? 'bg-[#e5c484]/15 border-[#e5c484] text-white shadow-md cursor-pointer'
                    : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-300 hover:border-zinc-700 cursor-pointer'
                }`}
              >
                {cell.day ? (
                  <>
                    <div className="flex items-center justify-between w-full">
                      <span className={`text-xs font-semibold ${cell.isToday ? 'text-[#e5c484]' : 'text-zinc-400'}`}>
                        {cell.day}
                      </span>
                      {cell.isToday && (
                        <span className="text-[9px] bg-[#e5c484] text-black px-1.5 py-0.2 rounded font-bold">
                          Hoje
                        </span>
                      )}
                    </div>
                    {cell.count > 0 ? (
                      <div className="mt-1 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span className="text-[10px] text-zinc-300 font-mono tabular-nums">
                          {cell.count} at.
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-zinc-600">—</span>
                    )}
                  </>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* VIEW MODE 4: VISUALIZAÇÃO LISTA */}
      {viewMode === 'lista' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
            <h3 className="font-serif text-lg text-white flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#e5c484]" />
              <span>Lista de Agendamentos ({filteredAppointments.length})</span>
            </h3>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#e5c484] hover:underline cursor-pointer"
              >
                Limpar busca
              </button>
            )}
          </div>

          {filteredAppointments.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-zinc-800/60 flex items-center justify-center mx-auto text-zinc-500">
                <Calendar className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-zinc-300">Nenhum agendamento encontrado</p>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                {searchQuery || statusFilter !== 'todos' || dateFilter !== 'todos'
                  ? 'Nenhum agendamento coincide com os filtros aplicados.'
                  : 'Não há agendamentos cadastrados no momento.'}
              </p>
              <button
                type="button"
                onClick={onOpenNewAppointment}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Novo Agendamento</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {filteredAppointments.map((app) => (
                <div
                  key={app.id}
                  className="py-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-zinc-950/40 px-3 rounded-xl transition-all"
                >
                  <div className="flex items-center gap-3.5">
                    <AvatarWithFallback src={app.avatar} alt={app.client} sizeClass="w-12 h-12" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">{app.client}</h4>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            app.status === 'Confirmado'
                              ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                              : app.status === 'Em Andamento'
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                              : app.status === 'Concluído'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>

                      <p className="text-xs text-[#e5c484] mt-0.5">{app.service}</p>

                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-zinc-400">
                        <span className="flex items-center gap-1 text-zinc-300">
                          <Scissors className="w-3.5 h-3.5 text-[#e5c484]" />
                          <span>{app.professional}</span>
                        </span>
                        <span>·</span>
                        <span className="font-mono text-emerald-400 font-semibold">
                          R$ {app.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                        {app.depositAmount ? (
                          <>
                            <span>·</span>
                            <span className="text-[11px] text-zinc-400">
                              Sinal: R$ {app.depositAmount} ({app.depositConfirmed ? 'Pago' : 'Pendente'})
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0 justify-between md:justify-end">
                    <div className="text-left md:text-right">
                      <span className="text-xs font-mono font-semibold text-white bg-zinc-950 px-3 py-1.5 rounded-lg border border-zinc-800">
                        {app.date} · {app.time}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenReschedule(app)}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-[#e5c484]/40 text-xs text-[#e5c484] font-medium cursor-pointer"
                        title="Reagendar data, hora ou profissional"
                      >
                        Reagendar
                      </button>

                      {app.status !== 'Em Andamento' && app.status !== 'Concluído' && (
                        <button
                          type="button"
                          onClick={() => onUpdateAppointmentStatus(app.id, 'Em Andamento')}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-amber-500/30 text-amber-300 text-xs font-medium cursor-pointer"
                          title="Marcar como Em Andamento"
                        >
                          Iniciar
                        </button>
                      )}
                      {app.status !== 'Concluído' && (
                        <button
                          type="button"
                          onClick={() => onUpdateAppointmentStatus(app.id, 'Concluído')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-medium cursor-pointer"
                          title="Marcar como Concluído"
                        >
                          Concluir
                        </button>
                      )}
                      {app.status !== 'Cancelado' && (
                        <button
                          type="button"
                          onClick={() => onUpdateAppointmentStatus(app.id, 'Cancelado')}
                          className="px-2 py-1.5 rounded-lg bg-zinc-900 hover:bg-rose-500/20 border border-zinc-800 text-zinc-400 hover:text-rose-300 text-xs cursor-pointer"
                          title="Cancelar agendamento"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigateAdmin('financeiro')}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-[#e5c484] font-medium flex items-center gap-1 cursor-pointer"
                        title="Abrir comanda no Financeiro"
                      >
                        <DollarSign className="w-3 h-3" />
                        <span>Comanda</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FILA DE ESPERA E ENCAIXES */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800">
          <div>
            <h3 className="font-serif text-base text-white flex items-center gap-2">
              <BookmarkPlus className="w-4 h-4 text-[#e5c484]" />
              <span>Fila de Espera & Encaixes Rápidos ({activeWaitlist.length})</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Clientes aguardando desistências ou vagas de emergência na agenda
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddWaiting((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/30 text-xs text-[#e5c484] cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar à Fila</span>
          </button>
        </div>

        {waitlistFeedback && (
          <p className="text-xs text-emerald-300">{waitlistFeedback}</p>
        )}

        {showAddWaiting && (
          <form onSubmit={handleAddWaitingClient} className="p-4 bg-zinc-950 rounded-xl border border-zinc-800 space-y-3">
            <h4 className="text-xs font-semibold text-white">Cadastrar Cliente na Fila de Espera</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="Nome da cliente"
                value={newWaitClient}
                onChange={(e) => setNewWaitClient(e.target.value)}
                required
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#e5c484]"
              />
              <input
                type="text"
                placeholder="Telefone / WhatsApp"
                value={newWaitPhone}
                onChange={(e) => setNewWaitPhone(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#e5c484]"
              />
              <input
                type="text"
                placeholder="Serviço desejado"
                value={newWaitService}
                onChange={(e) => setNewWaitService(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#e5c484]"
              />
              <select
                value={newWaitProf}
                onChange={(e) => setNewWaitProf(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#e5c484]"
              >
                <option value="">Qualquer profissional</option>
                {profOptions.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <input
                type="date"
                min={todayISO}
                value={newWaitDateISO}
                onChange={(e) => setNewWaitDateISO(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#e5c484]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Preferência de horário (ex: Tarde após 14h)"
                value={newWaitPref}
                onChange={(e) => setNewWaitPref(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#e5c484]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddWaiting(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 text-zinc-400 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
              >
                Salvar na Fila
              </button>
            </div>
          </form>
        )}

        {activeWaitlist.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-4">
            Nenhum cliente aguardando na fila de espera no momento.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeWaitlist.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-zinc-950/80 border border-zinc-800 rounded-xl flex items-center justify-between gap-3"
              >
                <div>
                  <h4 className="text-xs font-semibold text-white">{item.clientName}</h4>
                  <p className="text-[11px] text-[#e5c484]">{item.serviceName}</p>
                  <p className="text-[10px] text-zinc-400 mt-0.5">
                    Prof: {item.professionalName} · {formatISODateBR(item.desiredDateISO)} · {item.desiredTimeRange}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onFitWaitlistItem ? onFitWaitlistItem(item) : onOpenNewAppointment()
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#e5c484]/15 hover:bg-[#e5c484]/25 border border-[#e5c484]/40 text-xs text-[#e5c484] font-medium cursor-pointer"
                  >
                    Encaixar
                  </button>
                  {onRemoveWaitlistItem && (
                    <button
                      type="button"
                      onClick={() => onRemoveWaitlistItem(item.id)}
                      className="p-1.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                      title="Remover da fila"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RE-SCHEDULING MODAL */}
      {reschedulingApp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-[#e5c484]" />
                <span>Reagendar Atendimento</span>
              </h3>
              <button
                type="button"
                onClick={() => setReschedulingApp(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-zinc-400 block mb-1">Cliente & Serviço</span>
                <p className="font-semibold text-white">{reschedulingApp.client}</p>
                <p className="text-[#e5c484]">{reschedulingApp.service}</p>
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Nova Data</label>
                <input
                  type="date"
                  min={todayISO}
                  value={rescheduleDateISO}
                  onChange={(e) => setRescheduleDateISO(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none focus:border-[#e5c484]"
                />
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Novo Horário</label>
                <select
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none focus:border-[#e5c484]"
                >
                  {TIME_SLOTS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Profissional Atribuído</label>
                <select
                  value={rescheduleProf}
                  onChange={(e) => setRescheduleProf(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none focus:border-[#e5c484]"
                >
                  {profOptions.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {rescheduleError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{rescheduleError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setReschedulingApp(null)}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReschedule}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold cursor-pointer shadow-lg shadow-amber-500/20"
              >
                Confirmar Reagendamento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
