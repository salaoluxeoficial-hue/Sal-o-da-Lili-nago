import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Wallet,
  BookmarkPlus,
} from 'lucide-react';
import {
  Appointment,
  BookingWaitlistItem,
  ClientProfile,
  PixSettings,
  ProfessionalProfile,
  ServiceCatalogItem,
  WhatsAppSettings,
} from '../../types/salon';
import {
  calculateBookingSplit,
  formatISODateBR,
  getAvailableSlotsForDate,
  getProfessionalDayAvailability,
  getTodayISODate,
  normalizeAppointmentDateISO,
  toISODate,
  validateBookingRequest,
} from '../../utils/bookingUtils';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { PixBrandIcon } from '../icons/BrandIcons';
import { PixPaymentCard } from '../payment/PixPaymentCard';

interface ClientAgendaViewProps {
  client: ClientProfile;
  appointments: Appointment[];
  serviceCatalog: ServiceCatalogItem[];
  professionals: ProfessionalProfile[];
  pixSettings?: PixSettings;
  whatsappSettings?: WhatsAppSettings;
  preselectedServiceId?: string | null;
  onClearPreselectedService?: () => void;
  onCreateOwnAppointment: (
    appointment: Appointment
  ) => Promise<{ ok: boolean; message?: string }> | void;
  onRescheduleAppointment: (
    appointmentId: string,
    payload: {
      date: string;
      dateISO: string;
      time: string;
      professional: string;
    }
  ) => void;
  onReassignAppointmentProfessional: (appointmentId: string, professionalName: string) => void;
  onCancelAppointment: (appointmentId: string) => void;
  onJoinWaitlist?: (item: Omit<BookingWaitlistItem, 'id' | 'createdAt' | 'status'>) => Promise<{
    ok: boolean;
    message: string;
  }>;
  onClose?: () => void;
}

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
const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const ClientAgendaView: React.FC<ClientAgendaViewProps> = ({
  client,
  appointments,
  serviceCatalog,
  professionals,
  pixSettings,
  whatsappSettings,
  preselectedServiceId,
  onClearPreselectedService,
  onCreateOwnAppointment,
  onRescheduleAppointment,
  onReassignAppointmentProfessional,
  onCancelAppointment,
  onJoinWaitlist,
  onClose,
}) => {
  const agendaContainerRef = useRef<HTMLDivElement | null>(null);
  const now = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => getTodayISODate(), []);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);

  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    preselectedServiceId || serviceCatalog[0]?.id || ''
  );
  const [selectedProfId, setSelectedProfId] = useState<string>(() => {
    const pref = professionals.find(
      (p) =>
        (client.preferredProfessionalId && p.id === client.preferredProfessionalId) ||
        p.name.toLowerCase() === client.preferredProfessional.toLowerCase()
    );
    return pref?.id ?? professionals[0]?.id ?? '';
  });
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [depositConfirmed, setDepositConfirmed] = useState<boolean>(false);
  const [showPixDrawer, setShowPixDrawer] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);
  const [waitlistStatusMsg, setWaitlistStatusMsg] = useState<string | null>(null);

  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleDateISO, setRescheduleDateISO] = useState<string>(todayISO);
  const [rescheduleTime, setRescheduleTime] = useState<string>('');
  const [rescheduleProfName, setRescheduleProfName] = useState<string>('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedServiceId) {
      setSelectedServiceId(preselectedServiceId);
      onClearPreselectedService?.();
    }
  }, [preselectedServiceId, onClearPreselectedService]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (rescheduleTarget) {
        setRescheduleTarget(null);
      } else {
        onClose?.();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || rescheduleTarget) return;
      if (
        onClose &&
        agendaContainerRef.current &&
        !agendaContainerRef.current.contains(target) &&
        !target.closest('[data-nav-chrome="true"]')
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [rescheduleTarget, onClose]);

  const selectedService = useMemo(
    () => serviceCatalog.find((s) => s.id === selectedServiceId) ?? serviceCatalog[0],
    [serviceCatalog, selectedServiceId]
  );

  const selectedProfessional = useMemo(
    () => professionals.find((p) => p.id === selectedProfId) ?? professionals[0],
    [professionals, selectedProfId]
  );

  const effectiveDepositPct = selectedService?.requiresDeposit
    ? (selectedService.depositPercentage ?? 50)
    : 0;

  const split = useMemo(
    () => calculateBookingSplit(selectedService?.price ?? 0, effectiveDepositPct),
    [selectedService, effectiveDepositPct]
  );

  useEffect(() => {
    setDepositConfirmed(effectiveDepositPct === 0);
    setBookingError(null);
  }, [selectedServiceId, effectiveDepositPct]);

  const dayAvailability = useMemo(
    () => getProfessionalDayAvailability(selectedProfessional, selectedDateISO),
    [selectedProfessional, selectedDateISO]
  );

  const daySlots = useMemo(
    () =>
      getAvailableSlotsForDate({
        professional: selectedProfessional,
        dateISO: selectedDateISO,
        appointments,
        durationMinutes: selectedService?.durationMinutes ?? 60,
      }),
    [selectedProfessional, selectedDateISO, appointments, selectedService]
  );

  useEffect(() => {
    const valid = daySlots.some((s) => s.time === selectedTime && s.available);
    if (!valid) {
      const firstOpen = daySlots.find((s) => s.available);
      setSelectedTime(firstOpen?.time ?? '');
    }
  }, [daySlots, selectedTime]);

  const ownAppointments = useMemo(
    () =>
      appointments.filter(
        (a) =>
          (client.id && a.clientId && a.clientId === client.id) ||
          a.client.toLowerCase() === client.name.toLowerCase()
      ),
    [appointments, client.id, client.name]
  );

  const activeAppointments = useMemo(
    () =>
      ownAppointments.filter(
        (a) => a.status === 'Confirmado' || a.status === 'Em Andamento'
      ),
    [ownAppointments]
  );

  const historyAppointments = useMemo(
    () =>
      ownAppointments.filter(
        (a) => a.status === 'Concluído' || a.status === 'Cancelado'
      ),
    [ownAppointments]
  );

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{
      day: number | null;
      dateISO?: string;
      working?: boolean;
      hasAvailableSlot?: boolean;
      hasClientBooking?: boolean;
    }> = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateISO = toISODate(viewYear, viewMonth, d);
      const avail = getProfessionalDayAvailability(selectedProfessional, dateISO);
      const slots = avail.working
        ? getAvailableSlotsForDate({
            professional: selectedProfessional,
            dateISO,
            appointments,
            durationMinutes: selectedService?.durationMinutes ?? 60,
          })
        : [];
      const hasAvailableSlot = slots.some((s) => s.available);
      const hasClientBooking = ownAppointments.some((a) => {
        if (a.status === 'Cancelado') return false;
        return normalizeAppointmentDateISO(a) === dateISO;
      });
      cells.push({
        day: d,
        dateISO,
        working: avail.working,
        hasAvailableSlot,
        hasClientBooking,
      });
    }
    return cells;
  }, [viewYear, viewMonth, selectedProfessional, appointments, ownAppointments, selectedService]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    setBookingSuccess(null);

    const validation = validateBookingRequest({
      service: selectedService,
      professional: selectedProfessional,
      dateISO: selectedDateISO,
      time: selectedTime,
      appointments,
      depositConfirmed: effectiveDepositPct === 0 ? true : depositConfirmed,
    });

    if (!validation.valid || !selectedService || !selectedProfessional) {
      setBookingError(validation.error ?? 'Verifique os dados da reserva.');
      return;
    }

    const result = await onCreateOwnAppointment({
      id: `cli-${Date.now()}`,
      clientId: client.id,
      professionalId: selectedProfessional.id,
      serviceId: selectedService.id,
      client: client.name,
      service: selectedService.name,
      professional: selectedProfessional.name,
      time: selectedTime,
      durationMinutes: selectedService.durationMinutes ?? 60,
      date: selectedDateISO === todayISO ? 'Hoje' : formatISODateBR(selectedDateISO),
      dateISO: selectedDateISO,
      status: 'Confirmado',
      price: split.total,
      depositAmount: split.deposit50,
      remainingAmount: split.remaining50,
      // Sinal via Pix é confirmado manualmente pela recepção/administrador
      depositConfirmed: false,
      avatar: client.avatar,
    });

    if (result && result.ok === false) {
      setBookingError(result.message || 'Não foi possível concluir seu agendamento.');
      return;
    }

    setDepositConfirmed(effectiveDepositPct === 0);
    setBookingSuccess(
      effectiveDepositPct > 0
        ? `Agendamento para ${formatISODateBR(selectedDateISO)} às ${selectedTime} registrado. Sinal de R$ ${split.deposit50.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (${effectiveDepositPct}%) aguardando conferência da recepção.`
        : `Agendamento para ${formatISODateBR(selectedDateISO)} às ${selectedTime} registrado com sucesso.`
    );
  };

  const handleRequestWaitlist = async () => {
    if (!onJoinWaitlist || !selectedService || !selectedProfessional) return;
    const res = await onJoinWaitlist({
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      professionalId: selectedProfessional.id,
      professionalName: selectedProfessional.name,
      desiredDateISO: selectedDateISO,
      desiredTimeRange: 'Qualquer horário disponível',
      notes: 'Solicitado pelo Portal do Cliente',
    });
    setWaitlistStatusMsg(res.message);
  };

  const rescheduleProfObj = useMemo(
    () =>
      professionals.find(
        (p) => p.name.toLowerCase() === rescheduleProfName.toLowerCase()
      ) ?? professionals[0],
    [professionals, rescheduleProfName]
  );

  const rescheduleSlots = useMemo(() => {
    if (!rescheduleTarget) return [];
    return getAvailableSlotsForDate({
      professional: rescheduleProfObj,
      dateISO: rescheduleDateISO,
      appointments,
      durationMinutes: rescheduleTarget.durationMinutes ?? 60,
      ignoreAppointmentId: rescheduleTarget.id,
    });
  }, [rescheduleTarget, rescheduleProfObj, rescheduleDateISO, appointments]);

  useEffect(() => {
    if (!rescheduleTarget) return;
    const valid = rescheduleSlots.some((s) => s.time === rescheduleTime && s.available);
    if (!valid) {
      setRescheduleTime(rescheduleSlots.find((s) => s.available)?.time ?? '');
    }
  }, [rescheduleSlots, rescheduleTime, rescheduleTarget]);

  const openRescheduleModal = (app: Appointment) => {
    setRescheduleTarget(app);
    setRescheduleProfName(app.professional);
    const normISO = normalizeAppointmentDateISO(app);
    setRescheduleDateISO(normISO && normISO >= todayISO ? normISO : todayISO);
    setRescheduleTime(app.time);
    setRescheduleError(null);
  };

  const handleSubmitReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleTime) {
      setRescheduleError('Selecione uma data e um horário disponível.');
      return;
    }
    const slotOk = rescheduleSlots.some(
      (s) => s.time === rescheduleTime && s.available
    );
    if (!slotOk) {
      setRescheduleError('O horário escolhido está indisponível ou ocupado.');
      return;
    }

    onRescheduleAppointment(rescheduleTarget.id, {
      date:
        rescheduleDateISO === todayISO
          ? 'Hoje'
          : formatISODateBR(rescheduleDateISO),
      dateISO: rescheduleDateISO,
      time: rescheduleTime,
      professional: rescheduleProfName,
    });
    setRescheduleTarget(null);
  };

  const availableSlotCount = daySlots.filter((s) => s.available).length;

  return (
    <div ref={agendaContainerRef} className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="pb-3 border-b border-zinc-800/80 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl text-white flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-[#e5c484]" />
                <span>Agenda Personalizada</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Escolha serviço, profissional, data e horário disponível sem conflitos de agenda.
              </p>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar agenda"
                className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#dfd0c3] mb-1.5">
                1. Serviço desejado
              </label>
              <select
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
              >
                {serviceCatalog.length === 0 ? (
                  <option value="">Nenhum serviço disponível</option>
                ) : (
                  serviceCatalog.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name} — R$ {srv.price}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#dfd0c3] mb-1.5">
                2. Profissional responsável
              </label>
              <select
                value={selectedProfId}
                onChange={(e) => setSelectedProfId(e.target.value)}
                className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
              >
                {professionals.length === 0 ? (
                  <option value="">Nenhuma profissional disponível</option>
                ) : (
                  professionals.map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.name} ({prof.status})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {selectedProfessional && (
            <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800/80 flex items-center gap-3">
              <AvatarWithFallback
                src={selectedProfessional.avatar}
                alt={selectedProfessional.name}
                adjustment={selectedProfessional.avatarAdjustment}
                sizeClass="w-10 h-10"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">
                  {selectedProfessional.name} · {selectedProfessional.role}
                </p>
                <p className="text-[11px] text-[#b8a394] truncate">
                  Escala: {selectedProfessional.workHoursSummary}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#dfd0c3]">
                3. Selecione a data ({MONTH_NAMES[viewMonth]} {viewYear})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Mês anterior"
                  className="p-2 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-[#e5c484] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Próximo mês"
                  className="p-2 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-[#e5c484] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#b8a394] font-medium">
              {WEEKDAY_HEADERS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.dateISO) {
                  return <div key={`empty-${idx}`} className="h-10" />;
                }
                const isPast = cell.dateISO < todayISO;
                const isSelected = selectedDateISO === cell.dateISO;
                const isDisabled = isPast || !cell.working;

                return (
                  <button
                    key={cell.dateISO}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setSelectedDateISO(cell.dateISO!)}
                    className={`relative h-10 sm:h-11 rounded-xl text-xs font-medium tabular-nums flex flex-col items-center justify-center border transition-colors ${
                      isSelected
                        ? 'bg-[#e5c484] text-black border-[#e5c484] font-semibold cursor-pointer'
                        : isDisabled
                          ? 'bg-zinc-950/35 text-zinc-600 border-zinc-900 cursor-not-allowed'
                          : !cell.hasAvailableSlot
                            ? 'bg-zinc-950/60 text-zinc-400 border-zinc-800/70 hover:border-amber-500/40 cursor-pointer'
                            : 'bg-zinc-950/80 text-zinc-200 border-zinc-800 hover:border-[#e5c484]/55 cursor-pointer'
                    }`}
                    title={
                      isPast
                        ? 'Data passada'
                        : !cell.working
                          ? 'Profissional não atende neste dia'
                          : !cell.hasAvailableSlot
                            ? 'Sem horários livres — clique para entrar na fila de espera'
                            : `Disponível em ${formatISODateBR(cell.dateISO)}`
                    }
                  >
                    <span>{cell.day}</span>
                    {cell.hasClientBooking && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          isSelected ? 'bg-black' : 'bg-[#e5c484]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#dfd0c3]">
                4. Horários em {formatISODateBR(selectedDateISO)}
              </span>
              <span className="text-[11px] text-zinc-400">
                {dayAvailability.working
                  ? `${availableSlotCount} livres`
                  : 'Sem atendimento nesta data'}
              </span>
            </div>

            {!dayAvailability.working ? (
              <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800 text-xs text-zinc-400">
                {dayAvailability.reason} Selecione outra data no calendário acima.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {daySlots.map((slot) => {
                    const active = selectedTime === slot.time && slot.available;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedTime(slot.time)}
                        title={slot.reason}
                        className={`min-h-[40px] px-2.5 rounded-xl text-xs font-mono tabular-nums border transition-colors ${
                          active
                            ? 'bg-[#e5c484] text-black border-[#e5c484] font-semibold cursor-pointer'
                            : !slot.available
                              ? 'bg-zinc-950/35 text-zinc-600 border-zinc-900 line-through cursor-not-allowed'
                              : 'bg-zinc-950/80 text-zinc-200 border-zinc-800 hover:border-[#e5c484]/55 cursor-pointer'
                        }`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>

                {availableSlotCount === 0 && onJoinWaitlist && (
                  <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-[#e5c484]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-zinc-300">
                      Agenda cheia para {formatISODateBR(selectedDateISO)}. Deseja entrar na lista de espera?
                    </p>
                    <button
                      type="button"
                      onClick={handleRequestWaitlist}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#e5c484]/15 hover:bg-[#e5c484]/25 border border-[#e5c484]/45 text-xs text-[#e5c484] font-semibold cursor-pointer shrink-0"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Entrar na Fila de Espera</span>
                    </button>
                  </div>
                )}

                {waitlistStatusMsg && (
                  <p className="text-xs text-emerald-300">{waitlistStatusMsg}</p>
                )}
              </div>
            )}
          </div>
        </div>

        <form
          onSubmit={handleConfirmBooking}
          className="xl:col-span-5 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 space-y-5"
        >
          <div className="pb-3 border-b border-zinc-800/80 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#e5c484]" />
                <span>Resumo & Sinal de 50%</span>
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Cálculo automático atualizado ao alterar o serviço.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs bg-zinc-950/75 border border-zinc-800 rounded-xl p-4">
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Serviço</span>
              <span className="text-white font-medium text-right">
                {selectedService?.name ?? '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Profissional</span>
              <span className="text-[#dfd0c3] font-medium text-right">
                {selectedProfessional?.name ?? '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Data e Horário</span>
              <span className="font-mono text-white tabular-nums">
                {selectedTime
                  ? `${formatISODateBR(selectedDateISO)} · ${selectedTime}`
                  : 'Selecione um horário'}
              </span>
            </div>

            <div className="pt-3 mt-2 border-t border-zinc-800 space-y-2">
              <div className="flex justify-between">
                <span className="text-zinc-300">Valor total do serviço</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  R$ {split.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#e5c484] font-medium">Sinal obrigatório (50%)</span>
                <span className="font-mono font-bold text-[#e5c484] tabular-nums">
                  R$ {split.deposit50.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Saldo restante no atendimento (50%)</span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  R$ {split.remaining50.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {pixSettings && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setShowPixDrawer((prev) => !prev)}
                aria-expanded={showPixDrawer}
                className="w-full inline-flex items-center justify-between px-3.5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-b from-zinc-900 to-zinc-950 hover:border-[#e5c484]/55 border border-[#e5c484]/35 text-xs font-semibold text-[#e5c484] shadow-sm active:scale-[0.98] transition-all cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <PixBrandIcon className="w-4 h-4" />
                  <span>{showPixDrawer ? 'Ocultar QR Code Pix do Sinal' : 'Ver QR Code Pix para o Sinal (50%)'}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  R$ {split.deposit50.toLocaleString('pt-BR')}
                </span>
              </button>

              {showPixDrawer && (
                <PixPaymentCard
                  pixSettings={pixSettings}
                  whatsappSettings={whatsappSettings}
                  suggestedAmount={split.deposit50}
                  compact
                />
              )}
            </div>
          )}

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-zinc-950/75 border border-[#e5c484]/30 cursor-pointer">
            <input
              type="checkbox"
              checked={depositConfirmed}
              onChange={(e) => setDepositConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#e5c484] w-4 h-4 shrink-0 cursor-pointer"
            />
            <span className="text-xs text-zinc-200 leading-relaxed">
              Confirmo o registro do sinal de{' '}
              <strong className="text-[#e5c484] font-mono">
                R$ {split.deposit50.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </strong>{' '}
              (50%) para liberar o agendamento.{' '}
              <span className="block text-[11px] text-zinc-400 mt-1">
                O pagamento Pix é conferido manualmente pela recepção mediante envio do comprovante.
              </span>
            </span>
          </label>

          {bookingError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bookingError}</span>
            </div>
          )}

          {bookingSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{bookingSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!selectedTime || !depositConfirmed}
            className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-black text-xs font-semibold cursor-pointer transition-all"
          >
            {depositConfirmed
              ? 'Confirmar Agendamento com Sinal (50%)'
              : 'Confirme o Sinal de 50% para Agendar'}
          </button>
        </form>
      </div>

      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg text-white">Agendamentos & Reagendamento</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Acompanhe status, sinal de 50%, troca de profissional e reagendamento de horários.
            </p>
          </div>
          <span className="text-xs text-[#b8a394] tabular-nums">
            {ownAppointments.length} registros para {client.name}
          </span>
        </div>

        {ownAppointments.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-400">
            Você ainda não possui agendamentos registrados.
          </p>
        ) : (
          <div className="space-y-4">
            {activeAppointments.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#e5c484]">
                  Próximos & Em Andamento
                </h4>
                {activeAppointments.map((app) => {
                  const appSplit = calculateBookingSplit(app.price);
                  const depositVal = app.depositAmount ?? appSplit.deposit50;
                  const remVal = app.remainingAmount ?? appSplit.remaining50;

                  return (
                    <div
                      key={app.id}
                      className="p-4 rounded-xl bg-zinc-950/75 border border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white">{app.service}</p>
                          <span className="text-[11px] font-semibold text-emerald-400">
                            · {app.status}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                          <span className="inline-flex items-center gap-1 font-mono text-zinc-200 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#e5c484]" />
                            {app.date} · {app.time}
                          </span>
                          <span>·</span>
                          <span className="font-mono text-[#e5c484] tabular-nums">
                            Total R$ {app.price} (Sinal R$ {depositVal} / Restante R$ {remVal})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Profissional de ${app.service}`}
                          value={app.professional}
                          onChange={(e) =>
                            onReassignAppointmentProfessional(app.id, e.target.value)
                          }
                          className="min-h-[38px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                        >
                          {professionals.map((p) => (
                            <option key={p.id} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => openRescheduleModal(app)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Reagendar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onCancelAppointment(app.id)}
                          className="px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-300 hover:text-rose-300 text-xs font-medium cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {historyAppointments.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-zinc-800/70">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Histórico de Agendamentos & Status
                </h4>
                {historyAppointments.map((app) => (
                  <div
                    key={app.id}
                    className="p-3.5 rounded-xl bg-zinc-950/50 border border-zinc-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-200">{app.service}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {app.date} às {app.time} · {app.professional}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-[#e5c484] tabular-nums">
                        R$ {app.price}
                      </span>
                      <span
                        className={`font-semibold ${
                          app.status === 'Concluído' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {rescheduleTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setRescheduleTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 relative space-y-4 max-h-[90dvh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Fechar reagendamento"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                Reagendamento
              </p>
              <h3 className="font-serif text-lg text-white mt-0.5">
                {rescheduleTarget.service}
              </h3>
            </div>

            <form onSubmit={handleSubmitReschedule} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Profissional
                </label>
                <select
                  value={rescheduleProfName}
                  onChange={(e) => setRescheduleProfName(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                >
                  {professionals.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nova data (a partir de {formatISODateBR(todayISO)})
                </label>
                <input
                  type="date"
                  min={todayISO}
                  value={rescheduleDateISO}
                  onChange={(e) => setRescheduleDateISO(e.target.value)}
                  className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Horários disponíveis nesta data
                </label>
                {rescheduleSlots.length === 0 ? (
                  <p className="text-xs text-zinc-400 p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                    O profissional não atende nesta data. Selecione outro dia.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {rescheduleSlots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setRescheduleTime(slot.time)}
                        className={`min-h-[38px] rounded-xl text-xs font-mono border ${
                          rescheduleTime === slot.time && slot.available
                            ? 'bg-[#e5c484] text-black border-[#e5c484] font-semibold cursor-pointer'
                            : !slot.available
                              ? 'bg-zinc-950/35 text-zinc-600 border-zinc-900 line-through cursor-not-allowed'
                              : 'bg-zinc-950 text-zinc-200 border-zinc-800 hover:border-[#e5c484]/50 cursor-pointer'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {rescheduleError && (
                <p className="text-xs text-rose-300">{rescheduleError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!rescheduleTime}
                  className="px-5 py-2 rounded-xl bg-[#e5c484] disabled:opacity-40 text-black text-xs font-semibold cursor-pointer"
                >
                  Confirmar Novo Horário
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
