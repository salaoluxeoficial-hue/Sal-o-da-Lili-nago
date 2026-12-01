import { Appointment, BookingWaitlistItem } from '../types/salon';
import {
  ServiceResult,
  errResult,
  formatISODateToBR,
  getTodayISODate,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

function isMissingAppointmentColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist') ||
    msg.includes('column')
  );
}

function parseStartsAtToSaoPaulo(startsAtRaw: unknown): { dateISO: string; time: string } | null {
  if (!startsAtRaw) return null;
  const parsed = new Date(String(startsAtRaw));
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(parsed);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const dateISO = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  const time = `${getPart('hour')}:${getPart('minute')}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO) || !/^\d{2}:\d{2}$/.test(time)) return null;
  return { dateISO, time };
}

function buildStartsEndsTimestamps(dateISO: string, timeHHMM: string, durationMinutes: number) {
  const start = new Date(`${dateISO}T${timeHHMM}:00-03:00`);
  if (Number.isNaN(start.getTime())) {
    const now = new Date();
    return {
      starts_at: now.toISOString(),
      ends_at: new Date(now.getTime() + durationMinutes * 60_000).toISOString(),
    };
  }
  const end = new Date(start.getTime() + Math.max(15, durationMinutes) * 60_000);
  return {
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
  };
}

function mapAppointmentRow(row: Record<string, unknown>): Appointment {
  const parsedStart = parseStartsAtToSaoPaulo(row.starts_at);
  const dateISO = row.appointment_date
    ? String(row.appointment_date).slice(0, 10)
    : parsedStart?.dateISO || getTodayISODate();
  const time = row.appointment_time
    ? String(row.appointment_time).slice(0, 5)
    : parsedStart?.time || '09:00';

  let computedDuration = 60;
  if (typeof row.duration_minutes === 'number' && row.duration_minutes > 0) {
    computedDuration = Number(row.duration_minutes);
  } else if (row.starts_at && row.ends_at) {
    const diffMin = Math.round(
      (new Date(String(row.ends_at)).getTime() - new Date(String(row.starts_at)).getTime()) / 60_000
    );
    if (Number.isFinite(diffMin) && diffMin > 0) {
      computedDuration = diffMin;
    }
  }

  return {
    id: String(row.id),
    clientId: row.client_id ? String(row.client_id) : undefined,
    professionalId: row.professional_id ? String(row.professional_id) : undefined,
    serviceId: row.service_id ? String(row.service_id) : undefined,
    client: String(row.client_name || ''),
    service: String(row.service_name || ''),
    professional: String(row.professional_name || ''),
    time,
    durationMinutes: computedDuration,
    date: dateISO === getTodayISODate() ? 'Hoje' : formatISODateToBR(dateISO),
    dateISO,
    status: (row.status as Appointment['status']) || 'Confirmado',
    price: Number(row.price ?? 0),
    depositAmount: Number(row.deposit_amount ?? 0),
    remainingAmount: Number(row.remaining_amount ?? 0),
    depositConfirmed: Boolean(row.deposit_confirmed),
    avatar: String(row.avatar_url || ''),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapWaitlistRow(row: Record<string, unknown>): BookingWaitlistItem {
  return {
    id: String(row.id),
    clientId: row.client_id ? String(row.client_id) : undefined,
    clientName: String(row.client_name || ''),
    clientPhone: String(row.client_phone || ''),
    serviceId: row.service_id ? String(row.service_id) : undefined,
    serviceName: String(row.service_name || ''),
    professionalId: row.professional_id ? String(row.professional_id) : undefined,
    professionalName: String(row.professional_name || ''),
    desiredDateISO: String(row.desired_date || getTodayISODate()).slice(0, 10),
    desiredTimeRange: String(row.desired_time_range || 'Qualquer horário'),
    status: (row.status as BookingWaitlistItem['status']) || 'Aguardando',
    createdAt: String(row.created_at || new Date().toISOString()),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

export async function fetchAppointments(): Promise<ServiceResult<Appointment[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    let { data, error } = await sb.client
      .from('appointments')
      .select('*')
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true })
      .limit(200);

    if (error && isMissingAppointmentColumnError(error)) {
      const fallback = await sb.client
        .from('appointments')
        .select('*')
        .order('starts_at', { ascending: true })
        .limit(200);
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapAppointmentRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar agendamentos: ${msg}`);
  }
}

export async function createAppointmentRecord(
  input: Omit<Appointment, 'id'>
): Promise<ServiceResult<Appointment>> {
  const dateISO = input.dateISO || getTodayISODate();
  if (!input.client.trim() || !input.service.trim() || !input.professional.trim()) {
    return errResult('INVALID_INPUT', 'Preencha cliente, serviço e profissional para agendar.');
  }
  if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(input.time.trim())) {
    return errResult('INVALID_INPUT', 'Horário inválido. Utilize o formato HH:MM.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const durationMinutes = Math.max(15, Number(input.durationMinutes) || 60);
    const { starts_at, ends_at } = buildStartsEndsTimestamps(dateISO, input.time.trim(), durationMinutes);
    const payload = {
      client_id: isValidUUID(input.clientId) ? input.clientId : null,
      professional_id: isValidUUID(input.professionalId) ? input.professionalId : null,
      service_id: isValidUUID(input.serviceId) ? input.serviceId : null,
      client_name: input.client.trim(),
      service_name: input.service.trim(),
      professional_name: input.professional.trim(),
      appointment_date: dateISO,
      appointment_time: input.time.trim(),
      duration_minutes: durationMinutes,
      starts_at,
      ends_at,
      status: input.status || 'Confirmado',
      price: Math.max(0, Number(input.price) || 0),
      deposit_amount: Math.max(0, Number(input.depositAmount) || 0),
      remaining_amount: Math.max(0, Number(input.remainingAmount) || 0),
      deposit_confirmed: Boolean(input.depositConfirmed),
      avatar_url: input.avatar || '',
      notes: (input.notes || '').slice(0, 2000),
    };

    const { data, error } = await sb.client
      .from('appointments')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      mapAppointmentRow(data as Record<string, unknown>),
      'Agendamento registrado com sucesso.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar agendamento: ${msg}`);
  }
}

export async function updateAppointmentRecord(
  appointmentId: string,
  patch: Partial<Appointment>
): Promise<ServiceResult<Appointment>> {
  if (!isValidUUID(appointmentId)) {
    return errResult('INVALID_INPUT', 'Identificador de agendamento inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.dateISO !== undefined) payload.appointment_date = patch.dateISO;
    if (patch.time !== undefined) {
      if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(patch.time.trim())) {
        return errResult('INVALID_INPUT', 'Horário inválido. Utilize o formato HH:MM.');
      }
      payload.appointment_time = patch.time.trim();
    }
    if (patch.durationMinutes !== undefined) payload.duration_minutes = patch.durationMinutes;
    if (patch.professional !== undefined) payload.professional_name = patch.professional;
    if (patch.professionalId !== undefined) {
      payload.professional_id = isValidUUID(patch.professionalId) ? patch.professionalId : null;
    }
    if (patch.depositConfirmed !== undefined) payload.deposit_confirmed = patch.depositConfirmed;
    if (patch.notes !== undefined) payload.notes = patch.notes;

    if (patch.dateISO !== undefined && patch.time !== undefined) {
      const dur = Math.max(15, Number(patch.durationMinutes) || 60);
      const { starts_at, ends_at } = buildStartsEndsTimestamps(patch.dateISO, patch.time.trim(), dur);
      payload.starts_at = starts_at;
      payload.ends_at = ends_at;
    }

    const { data, error } = await sb.client
      .from('appointments')
      .update(payload)
      .eq('id', appointmentId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapAppointmentRow(data as Record<string, unknown>));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao atualizar agendamento: ${msg}`);
  }
}

export async function fetchWaitlist(): Promise<ServiceResult<BookingWaitlistItem[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('appointment_waitlist')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapWaitlistRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar fila de espera: ${msg}`);
  }
}

export async function createWaitlistRecord(
  entry: Omit<BookingWaitlistItem, 'id' | 'createdAt' | 'status'>
): Promise<ServiceResult<BookingWaitlistItem>> {
  if (!entry.clientName.trim() || !entry.serviceName.trim()) {
    return errResult('INVALID_INPUT', 'Informe cliente e serviço desejado.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('appointment_waitlist')
      .insert({
        client_id: isValidUUID(entry.clientId) ? entry.clientId : null,
        client_name: entry.clientName.trim(),
        client_phone: entry.clientPhone.trim(),
        service_id: isValidUUID(entry.serviceId) ? entry.serviceId : null,
        service_name: entry.serviceName.trim(),
        professional_id: isValidUUID(entry.professionalId) ? entry.professionalId : null,
        professional_name: entry.professionalName.trim() || 'Qualquer especialista',
        desired_date: entry.desiredDateISO || getTodayISODate(),
        desired_time_range: entry.desiredTimeRange || 'Qualquer horário',
        status: 'Aguardando',
        notes: entry.notes || '',
      })
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapWaitlistRow(data as Record<string, unknown>));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao registrar na fila de espera: ${msg}`);
  }
}

export async function updateWaitlistRecordStatus(
  id: string,
  status: BookingWaitlistItem['status']
): Promise<ServiceResult<void>> {
  if (!isValidUUID(id)) {
    return errResult('INVALID_INPUT', 'Identificador da lista de espera inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client
      .from('appointment_waitlist')
      .update({ status })
      .eq('id', id);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao atualizar lista de espera: ${msg}`);
  }
}
