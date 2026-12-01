import { Appointment, ProfessionalProfile, ServiceCatalogItem, VitrineItem } from '../types/salon';

const WEEKDAY_ABBR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export function getTodayISODate(): string {
  const now = new Date();
  return toISODate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getCurrentMinutesNow(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export interface BookingSplit {
  total: number;
  deposit50: number;
  remaining50: number;
}

export function calculateBookingSplit(
  totalPrice: number,
  depositPercentage = 50
): BookingSplit {
  const safeTotal = Math.max(0, Math.round(totalPrice * 100) / 100);
  const ratio = Math.min(100, Math.max(0, depositPercentage)) / 100;
  const deposit50 = Math.round(safeTotal * ratio * 100) / 100;
  const remaining50 = Math.round((safeTotal - deposit50) * 100) / 100;
  return {
    total: safeTotal,
    deposit50,
    remaining50,
  };
}

export function toISODate(year: number, monthZeroIndexed: number, day: number): string {
  const m = String(monthZeroIndexed + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function formatISODateBR(dateISO: string): string {
  const clean = dateISO.includes('T') ? dateISO.slice(0, 10) : dateISO;
  const [year, month, day] = clean.split('-');
  if (!year || !month || !day) return dateISO;
  return `${day}/${month}/${year}`;
}

export function normalizeAppointmentDateISO(app: Appointment): string {
  if (app.dateISO) {
    return app.dateISO.includes('T') ? app.dateISO.slice(0, 10) : app.dateISO;
  }
  if (app.date.toLowerCase() === 'hoje') {
    return getTodayISODate();
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(app.date)) {
    const [d, m, y] = app.date.split('/');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export function getWeekdayLabel(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return WEEKDAY_ABBR[dt.getDay()] ?? 'Seg';
}

export function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function hasAppointmentTimeConflict(params: {
  appointments: Appointment[];
  professionalId?: string;
  professionalName: string;
  dateISO: string;
  time: string;
  durationMinutes?: number;
  ignoreAppointmentId?: string;
}): boolean {
  const startA = parseMinutes(params.time);
  const endA = startA + Math.max(15, params.durationMinutes ?? 60);

  return params.appointments.some((app) => {
    if (params.ignoreAppointmentId && app.id === params.ignoreAppointmentId) return false;
    if (app.status === 'Cancelado') return false;

    const sameProf =
      (params.professionalId && app.professionalId && app.professionalId === params.professionalId) ||
      app.professional.trim().toLowerCase() === params.professionalName.trim().toLowerCase();
    if (!sameProf) return false;

    const appISO = normalizeAppointmentDateISO(app);
    if (appISO !== params.dateISO) return false;

    const startB = parseMinutes(app.time);
    const endB = startB + Math.max(15, app.durationMinutes ?? 60);

    return startA < endB && endA > startB;
  });
}

export interface SlotStatus {
  time: string;
  available: boolean;
  reason?: string;
}

export function getProfessionalDayAvailability(
  professional: ProfessionalProfile | undefined,
  dateISO: string
): { working: boolean; reason?: string; rawRange?: string } {
  if (!professional) {
    return { working: false, reason: 'Profissional não selecionado.' };
  }
  const todayISO = getTodayISODate();
  if (dateISO < todayISO) {
    return { working: false, reason: 'Data anterior ao dia atual.' };
  }
  if (professional.status === 'Folga' && dateISO === todayISO) {
    return { working: false, reason: `${professional.name} está em folga hoje.` };
  }

  const weekday = getWeekdayLabel(dateISO);
  const dayRule = professional.schedule.find(
    (d) => d.day.toLowerCase() === weekday.toLowerCase()
  );

  if (!dayRule || !dayRule.active) {
    return {
      working: false,
      reason: `${professional.name} não atende às ${weekday}.`,
    };
  }

  return { working: true, rawRange: dayRule.hours };
}

export function getAvailableSlotsForDate(params: {
  professional: ProfessionalProfile | undefined;
  dateISO: string;
  appointments: Appointment[];
  durationMinutes?: number;
  ignoreAppointmentId?: string;
}): SlotStatus[] {
  const { professional, dateISO, appointments, durationMinutes = 60, ignoreAppointmentId } = params;
  const dayCheck = getProfessionalDayAvailability(professional, dateISO);
  if (!dayCheck.working || !dayCheck.rawRange || !professional) {
    return [];
  }

  const todayISO = getTodayISODate();
  const currentMinutes = getCurrentMinutesNow();

  const rangeParts = dayCheck.rawRange.split(/[–-]/).map((p) => p.trim());
  const startMin = parseMinutes(rangeParts[0] || '09:00');
  const endMin = parseMinutes(rangeParts[1] || '19:00');

  const slots: SlotStatus[] = [];
  for (let m = startMin; m < endMin; m += 60) {
    const timeStr = formatMinutes(m);
    let available = true;
    let reason: string | undefined;

    if (dateISO === todayISO && m <= currentMinutes) {
      available = false;
      reason = 'Horário já encerrado hoje';
    }

    if (available && m + Math.max(15, durationMinutes) > endMin + 30) {
      available = false;
      reason = 'Duração excede o expediente';
    }

    if (available) {
      const conflict = hasAppointmentTimeConflict({
        appointments,
        professionalId: professional.id,
        professionalName: professional.name,
        dateISO,
        time: timeStr,
        durationMinutes,
        ignoreAppointmentId,
      });

      if (conflict) {
        available = false;
        reason = 'Horário ocupado para este profissional';
      }
    }

    slots.push({ time: timeStr, available, reason });
  }

  return slots;
}

export interface BookingValidationResult {
  valid: boolean;
  error?: string;
}

export function validateBookingRequest(params: {
  service: VitrineItem | ServiceCatalogItem | undefined;
  professional: ProfessionalProfile | undefined;
  dateISO: string;
  time: string;
  appointments: Appointment[];
  depositConfirmed: boolean;
  ignoreAppointmentId?: string;
}): BookingValidationResult {
  if (!params.service) {
    return { valid: false, error: 'Selecione um serviço antes de continuar.' };
  }
  if (!params.professional) {
    return { valid: false, error: 'Selecione um profissional disponível.' };
  }
  const todayISO = getTodayISODate();
  if (!params.dateISO || params.dateISO < todayISO) {
    return { valid: false, error: 'Selecione uma data válida a partir de hoje.' };
  }
  if (!params.time) {
    return { valid: false, error: 'Selecione um horário disponível.' };
  }

  const slots = getAvailableSlotsForDate({
    professional: params.professional,
    dateISO: params.dateISO,
    appointments: params.appointments,
    durationMinutes: params.service.durationMinutes ?? 60,
    ignoreAppointmentId: params.ignoreAppointmentId,
  });

  const matchingSlot = slots.find((s) => s.time === params.time);
  if (!matchingSlot || !matchingSlot.available) {
    return {
      valid: false,
      error:
        matchingSlot?.reason ??
        'Este horário está indisponível para o profissional selecionado.',
    };
  }

  if (!params.depositConfirmed) {
    return {
      valid: false,
      error:
        'A confirmação do sinal de reserva é obrigatória antes de confirmar o agendamento.',
    };
  }

  return { valid: true };
}
