import {
  AlternativePaymentConfig,
  ClientAdvancePaymentItem,
  CreditCardPaymentConfig,
  ExpenseRecord,
  PaymentRecord,
  PixSettings,
} from '../types/salon';
import { logAuditEvent } from './authService';
import {
  ServiceResult,
  errResult,
  formatISODateToBR,
  formatNowHHMM,
  getTodayISODate,
  isValidHttpsUrl,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

export interface PersistedPaymentSettingsBundle {
  pixSettings: PixSettings;
  cardConfig: CreditCardPaymentConfig;
  alternativeConfig: AlternativePaymentConfig;
}

function mapPaymentRow(row: Record<string, unknown>): PaymentRecord {
  const dateISO = row.payment_date ? String(row.payment_date).slice(0, 10) : getTodayISODate();
  return {
    id: String(row.id),
    appointmentId: row.appointment_id ? String(row.appointment_id) : undefined,
    clientId: row.client_id ? String(row.client_id) : undefined,
    professionalId: row.professional_id ? String(row.professional_id) : undefined,
    client: String(row.client_name || ''),
    service: String(row.service_name || ''),
    amount: Number(row.amount ?? 0),
    method: (row.method as PaymentRecord['method']) || 'PIX',
    status: (row.status as PaymentRecord['status']) || 'Pendente',
    date: formatISODateToBR(dateISO),
    dateISO,
    time: String(row.payment_time || '09:00'),
    confirmedBy: row.confirmed_by ? String(row.confirmed_by) : undefined,
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : undefined,
    refundReason: row.refund_reason ? String(row.refund_reason) : undefined,
    refundedBy: row.refunded_by ? String(row.refunded_by) : undefined,
    refundedAt: row.refunded_at ? String(row.refunded_at) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapExpenseRow(row: Record<string, unknown>): ExpenseRecord {
  const dateISO = row.due_date ? String(row.due_date).slice(0, 10) : getTodayISODate();
  return {
    id: String(row.id),
    title: String(row.title || ''),
    category: (row.category as ExpenseRecord['category']) || 'Outros',
    amount: Number(row.amount ?? 0),
    status: (row.status as ExpenseRecord['status']) || 'Pendente',
    dueDate: formatISODateToBR(dateISO),
    dateISO,
    paidDate: row.paid_date ? formatISODateToBR(String(row.paid_date)) : undefined,
    recipient: String(row.recipient || ''),
  };
}

export async function fetchPaymentRecords(): Promise<ServiceResult<PaymentRecord[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('payment_records')
      .select('*')
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapPaymentRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar movimentações financeiras: ${msg}`);
  }
}

export async function createPaymentRecord(
  input: Omit<PaymentRecord, 'id'>
): Promise<ServiceResult<PaymentRecord>> {
  if (!input.client.trim() || !input.service.trim() || Number(input.amount) <= 0) {
    return errResult('INVALID_INPUT', 'Informe cliente, serviço e valor positivo para a comanda.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('payment_records')
      .insert({
        appointment_id: isValidUUID(input.appointmentId) ? input.appointmentId : null,
        client_id: isValidUUID(input.clientId) ? input.clientId : null,
        professional_id: isValidUUID(input.professionalId) ? input.professionalId : null,
        client_name: input.client.trim(),
        service_name: input.service.trim(),
        amount: Math.max(0, Number(input.amount) || 0),
        method: input.method,
        status: input.status || 'Pendente',
        payment_date: input.dateISO || getTodayISODate(),
        payment_time: input.time || formatNowHHMM(),
        confirmed_by: input.confirmedBy || null,
        confirmed_at: input.status === 'Confirmado' ? new Date().toISOString() : null,
        notes: input.notes || '',
      })
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapPaymentRow(data as Record<string, unknown>), 'Comanda registrada.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao registrar pagamento: ${msg}`);
  }
}

export async function confirmPaymentRecord(
  paymentId: string,
  actorName: string
): Promise<ServiceResult<PaymentRecord>> {
  if (!isValidUUID(paymentId)) {
    return errResult('INVALID_INPUT', 'Identificador de pagamento inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('payment_records')
      .update({
        status: 'Confirmado',
        confirmed_by: actorName,
        confirmed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', paymentId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    await logAuditEvent({
      action: 'CONFIRM_PAYMENT',
      entityType: 'payment_records',
      entityId: paymentId,
      details: { confirmedBy: actorName },
    });

    return okResult(mapPaymentRow(data as Record<string, unknown>), 'Pagamento confirmado.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao confirmar pagamento: ${msg}`);
  }
}

export async function cancelPaymentRecord(
  paymentId: string
): Promise<ServiceResult<PaymentRecord>> {
  if (!isValidUUID(paymentId)) {
    return errResult('INVALID_INPUT', 'Identificador de comanda inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await sb.client
      .from('payment_records')
      .update({
        status: 'Cancelado',
        updated_at: nowIso,
      })
      .eq('id', paymentId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    await logAuditEvent({
      action: 'CANCEL_PAYMENT',
      entityType: 'payment_records',
      entityId: paymentId,
    });

    return okResult(mapPaymentRow(data as Record<string, unknown>), 'Comanda cancelada.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao cancelar comanda: ${msg}`);
  }
}

export async function refundPaymentRecord(params: {
  paymentId: string;
  actorName: string;
  reason: string;
}): Promise<ServiceResult<PaymentRecord>> {
  if (!isValidUUID(params.paymentId)) {
    return errResult('INVALID_INPUT', 'Identificador de pagamento inválido.');
  }
  if (!params.reason.trim()) {
    return errResult('INVALID_INPUT', 'Informe o motivo do estorno para registro em auditoria.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await sb.client
      .from('payment_records')
      .update({
        status: 'Estornado',
        refund_reason: params.reason.trim(),
        refunded_by: params.actorName,
        refunded_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', params.paymentId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    await logAuditEvent({
      action: 'REFUND_PAYMENT',
      entityType: 'payment_records',
      entityId: params.paymentId,
      details: { refundedBy: params.actorName, reason: params.reason.trim() },
    });

    return okResult(
      mapPaymentRow(data as Record<string, unknown>),
      'Estorno registrado e auditado com sucesso.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao registrar estorno: ${msg}`);
  }
}

export async function fetchPaymentSettingsBundle(): Promise<
  ServiceResult<PersistedPaymentSettingsBundle>
> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('payment_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    if (!data) {
      return okResult({
        pixSettings: {
          enabled: false,
          qrCodeImage: '',
          qrCodeFileName: '',
          pixKey: '',
          holderName: 'Salão da Lili',
          bankName: '',
          instructions: '',
        },
        cardConfig: {
          enabled: false,
          externalUrl: '',
          instructions: 'Pagamento processado em link externo seguro.',
        },
        alternativeConfig: {
          cashEnabled: true,
          debitEnabled: true,
          instructions: 'Recebimento presencial na recepção do Salão da Lili.',
        },
      });
    }

    return okResult({
      pixSettings: {
        enabled: Boolean(data.pix_enabled),
        qrCodeImage: String(data.pix_qr_code_url || ''),
        qrCodeFileName: String(data.pix_qr_file_name || ''),
        pixKey: String(data.pix_key || ''),
        holderName: String(data.pix_holder_name || 'Salão da Lili'),
        bankName: String(data.pix_bank_name || ''),
        instructions: String(data.pix_instructions || ''),
      },
      cardConfig: {
        enabled: Boolean(data.card_enabled),
        externalUrl: String(data.card_external_url || ''),
        instructions: String(data.card_instructions || ''),
      },
      alternativeConfig: {
        cashEnabled: data.cash_enabled !== false,
        debitEnabled: data.debit_enabled !== false,
        instructions: String(data.alternative_instructions || ''),
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar configurações de pagamento: ${msg}`);
  }
}

export async function savePaymentSettingsBundle(
  bundle: PersistedPaymentSettingsBundle
): Promise<ServiceResult<PersistedPaymentSettingsBundle>> {
  if (bundle.cardConfig.enabled && !isValidHttpsUrl(bundle.cardConfig.externalUrl)) {
    return errResult(
      'INVALID_INPUT',
      'O link de pagamento com cartão deve começar com https:// e apontar para um provedor válido.'
    );
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('payment_settings').upsert({
      id: 'default',
      pix_enabled: bundle.pixSettings.enabled,
      pix_qr_code_url: bundle.pixSettings.qrCodeImage || '',
      pix_qr_file_name: bundle.pixSettings.qrCodeFileName || '',
      pix_key: bundle.pixSettings.pixKey || '',
      pix_holder_name: bundle.pixSettings.holderName || 'Salão da Lili',
      pix_bank_name: bundle.pixSettings.bankName || '',
      pix_instructions: bundle.pixSettings.instructions || '',
      card_enabled: bundle.cardConfig.enabled,
      card_external_url: bundle.cardConfig.externalUrl.trim(),
      card_instructions: bundle.cardConfig.instructions,
      cash_enabled: bundle.alternativeConfig.cashEnabled,
      debit_enabled: bundle.alternativeConfig.debitEnabled,
      alternative_instructions: bundle.alternativeConfig.instructions,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(bundle, 'Configurações de pagamento salvas com sucesso.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar configurações financeiras: ${msg}`);
  }
}

export async function fetchExpenses(): Promise<ServiceResult<ExpenseRecord[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('expenses')
      .select('*')
      .order('due_date', { ascending: false })
      .limit(200);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapExpenseRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar despesas: ${msg}`);
  }
}

export async function createExpenseRecord(
  expense: Omit<ExpenseRecord, 'id'>
): Promise<ServiceResult<ExpenseRecord>> {
  if (!expense.title.trim() || expense.amount <= 0) {
    return errResult('INVALID_INPUT', 'Informe título e valor positivo para a despesa.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('expenses')
      .insert({
        title: expense.title.trim(),
        category: expense.category,
        amount: Number(expense.amount),
        status: expense.status,
        due_date: expense.dateISO || getTodayISODate(),
        paid_date: expense.status === 'Paga' ? getTodayISODate() : null,
        recipient: expense.recipient.trim(),
      })
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapExpenseRow(data as Record<string, unknown>), 'Despesa cadastrada.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao criar despesa: ${msg}`);
  }
}

export async function markExpensePaidRecord(expenseId: string): Promise<ServiceResult<ExpenseRecord>> {
  if (!isValidUUID(expenseId)) {
    return errResult('INVALID_INPUT', 'Identificador de despesa inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('expenses')
      .update({
        status: 'Paga',
        paid_date: getTodayISODate(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', expenseId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapExpenseRow(data as Record<string, unknown>));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao baixar despesa: ${msg}`);
  }
}

export async function deleteExpenseRecord(expenseId: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(expenseId)) {
    return errResult('INVALID_INPUT', 'Identificador de despesa inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('expenses').delete().eq('id', expenseId);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao remover despesa: ${msg}`);
  }
}

function mapClientAdvanceRow(row: Record<string, unknown>): ClientAdvancePaymentItem {
  const iso = row.created_at ? String(row.created_at).slice(0, 10) : getTodayISODate();
  return {
    id: String(row.id),
    clientId: row.client_id ? String(row.client_id) : undefined,
    professionalId: row.professional_id ? String(row.professional_id) : undefined,
    date: formatISODateToBR(iso),
    dateISO: iso,
    purpose: String(row.purpose || ''),
    professional: String(row.professional_name || 'Salão da Lili'),
    amount: Number(row.amount ?? 0),
    status: (row.status as ClientAdvancePaymentItem['status']) || 'Pendente',
    confirmedBy: row.confirmed_by ? String(row.confirmed_by) : undefined,
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : undefined,
  };
}

export async function fetchClientAdvances(
  clientId?: string
): Promise<ServiceResult<ClientAdvancePaymentItem[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    let query = sb.client
      .from('client_advances')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (isValidUUID(clientId)) {
      query = query.eq('client_id', clientId);
    }

    const { data, error } = await query;
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapClientAdvanceRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar créditos e adiantamentos: ${msg}`);
  }
}

export async function createClientAdvanceRecord(params: {
  clientId: string;
  professionalId?: string;
  professionalName: string;
  purpose: string;
  amount: number;
}): Promise<ServiceResult<ClientAdvancePaymentItem>> {
  if (!isValidUUID(params.clientId)) {
    return errResult('INVALID_INPUT', 'Ficha do cliente não vinculada ao banco para registrar crédito.');
  }
  if (!params.purpose.trim() || !Number.isFinite(params.amount) || params.amount <= 0) {
    return errResult('INVALID_INPUT', 'Informe a finalidade e um valor positivo para o adiantamento.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('client_advances')
      .insert({
        client_id: params.clientId,
        professional_id: isValidUUID(params.professionalId) ? params.professionalId : null,
        professional_name: params.professionalName.trim() || 'Salão da Lili',
        purpose: params.purpose.trim(),
        amount: Math.round(params.amount * 100) / 100,
        status: 'Pendente',
      })
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(
      mapClientAdvanceRow(data as Record<string, unknown>),
      'Adiantamento registrado como Pendente aguardando confirmação da recepção.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao registrar adiantamento: ${msg}`);
  }
}

export async function confirmClientAdvanceRecord(params: {
  advanceId: string;
  status: 'Disponível como crédito' | 'Aplicado em reserva' | 'Cancelado';
  actorName: string;
}): Promise<ServiceResult<ClientAdvancePaymentItem>> {
  if (!isValidUUID(params.advanceId)) {
    return errResult('INVALID_INPUT', 'Identificador do adiantamento inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await sb.client
      .from('client_advances')
      .update({
        status: params.status,
        confirmed_by: params.actorName,
        confirmed_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', params.advanceId)
      .select('*')
      .single();

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    await logAuditEvent({
      action: 'UPDATE_CLIENT_ADVANCE',
      entityType: 'client_advances',
      entityId: params.advanceId,
      details: { status: params.status, confirmedBy: params.actorName },
    });

    return okResult(mapClientAdvanceRow(data as Record<string, unknown>));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao atualizar adiantamento: ${msg}`);
  }
}
