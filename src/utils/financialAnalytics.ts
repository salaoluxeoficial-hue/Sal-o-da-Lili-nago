import {
  Appointment,
  ClientProfile,
  ExpenseRecord,
  PaymentRecord,
  ProfessionalProfile,
} from '../types/salon';
import { getTodayISODate, normalizeAppointmentDateISO } from './bookingUtils';

export function shiftISODate(baseISO: string, daysOffset: number): string {
  const parts = baseISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getTodayISODate();
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  date.setDate(date.getDate() + daysOffset);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatISODateToShort(iso: string): string {
  const parts = iso.split('-');
  if (parts.length < 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export function formatCurrencyBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export interface FinancialWalletMetrics {
  totalFaturado: number;
  totalRecebido: number;
  totalPendente: number;
  receitas: number;
  despesasPagas: number;
  despesasPendentes: number;
  saldoDisponivel: number;
  taxaLiquidez: number;
}

export function computeFinancialWallet(
  transactions: PaymentRecord[],
  expenses: ExpenseRecord[],
  periodDays: number,
  refDateISO: string = getTodayISODate()
): FinancialWalletMetrics {
  const minDateISO = shiftISODate(refDateISO, -periodDays);

  const periodTxs = transactions.filter(
    (t) =>
      t.dateISO >= minDateISO &&
      t.dateISO <= refDateISO &&
      t.status !== 'Cancelado' &&
      t.status !== 'Estornado'
  );

  const confirmedTxs = periodTxs.filter((t) => t.status === 'Confirmado');
  const pendingTxs = periodTxs.filter((t) => t.status === 'Pendente');

  const totalFaturado = periodTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const totalRecebido = confirmedTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const totalPendente = pendingTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const periodExpenses = expenses.filter(
    (e) => e.dateISO >= minDateISO && e.dateISO <= refDateISO
  );

  const despesasPagas = periodExpenses
    .filter((e) => e.status === 'Paga')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const despesasPendentes = expenses
    .filter((e) => e.status === 'Pendente')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const receitas = totalFaturado;
  const saldoDisponivel = Math.max(0, totalRecebido - despesasPagas);
  const taxaLiquidez =
    totalRecebido > 0 ? Math.round((saldoDisponivel / totalRecebido) * 100) : 0;

  return {
    totalFaturado,
    totalRecebido,
    totalPendente,
    receitas,
    despesasPagas,
    despesasPendentes,
    saldoDisponivel,
    taxaLiquidez,
  };
}

export interface RechartsPoint {
  date: string;
  fullDate: string;
  faturamento: number;
  periodoAnterior: number;
  recebido: number;
}

export function generateRechartsData(
  transactions: PaymentRecord[],
  period: '7d' | '30d' | '90d',
  refDateISO: string = getTodayISODate()
): RechartsPoint[] {
  const daysCount = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const points: RechartsPoint[] = [];

  if (period === '90d') {
    for (let i = 11; i >= 0; i--) {
      const weekStartISO = shiftISODate(refDateISO, -i * 7 - 6);
      const weekEndISO = shiftISODate(refDateISO, -i * 7);
      const priorStartISO = shiftISODate(weekStartISO, -84);
      const priorEndISO = shiftISODate(weekEndISO, -84);

      const weekTxs = transactions.filter(
        (t) =>
          t.dateISO >= weekStartISO &&
          t.dateISO <= weekEndISO &&
          t.status !== 'Cancelado' &&
          t.status !== 'Estornado'
      );
      const priorTxs = transactions.filter(
        (t) =>
          t.dateISO >= priorStartISO &&
          t.dateISO <= priorEndISO &&
          t.status !== 'Cancelado' &&
          t.status !== 'Estornado'
      );

      const faturamento = weekTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const priorFat = priorTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
      const recebido = weekTxs
        .filter((t) => t.status === 'Confirmado')
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

      points.push({
        date: `Sem ${12 - i}`,
        fullDate: `${formatISODateToShort(weekStartISO)} a ${formatISODateToShort(weekEndISO)}`,
        faturamento,
        periodoAnterior: priorFat,
        recebido,
      });
    }
    return points;
  }

  for (let i = daysCount - 1; i >= 0; i--) {
    const curISO = shiftISODate(refDateISO, -i);
    const priorISO = shiftISODate(curISO, -daysCount);

    const dayTxs = transactions.filter(
      (t) => t.dateISO === curISO && t.status !== 'Cancelado' && t.status !== 'Estornado'
    );
    const priorDayTxs = transactions.filter(
      (t) => t.dateISO === priorISO && t.status !== 'Cancelado' && t.status !== 'Estornado'
    );

    const faturamento = dayTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const priorFat = priorDayTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const recebido = dayTxs
      .filter((t) => t.status === 'Confirmado')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    points.push({
      date: formatISODateToShort(curISO),
      fullDate: curISO,
      faturamento,
      periodoAnterior: priorFat,
      recebido,
    });
  }

  return points;
}

export interface ComparativeAnalytics {
  currentRevenue: number;
  priorRevenue: number;
  revenueGrowthPercent: number;
  confirmedCurrentRevenue: number;
  confirmedPriorRevenue: number;
  confirmedGrowthPercent: number;
  pendingCurrentAmount: number;
  refundedCurrentAmount: number;
  scheduledForecastRevenue: number;
  currentAppointmentsCount: number;
  priorAppointmentsCount: number;
  appointmentsGrowthPercent: number;
  newClientsCount: number;
  topServices: Array<{ service: string; revenue: number; count: number; share: number }>;
}

export interface ProfessionalCommissionSummary {
  professionalId: string;
  professionalName: string;
  role: string;
  commissionRate: number;
  confirmedRevenue: number;
  confirmedTransactionsCount: number;
  commissionPayable: number;
  scheduledForecastRevenue: number;
  scheduledAppointmentsCount: number;
  monthlyGoal: number;
}

export function computeProfessionalCommissionsFromPayments(
  professionals: ProfessionalProfile[],
  paymentRecords: PaymentRecord[],
  appointments: Appointment[]
): ProfessionalCommissionSummary[] {
  const apptById = new Map<string, Appointment>();
  appointments.forEach((a) => apptById.set(a.id, a));

  return professionals
    .filter((p) => p.isActive !== false)
    .map((prof) => {
      const rate = Number(prof.commissionRate) || 0;
      const confirmedProfPayments = paymentRecords.filter((pay) => {
        if (pay.status !== 'Confirmado') return false;
        if (pay.professionalId && pay.professionalId === prof.id) return true;
        if (pay.appointmentId) {
          const linkedAppt = apptById.get(pay.appointmentId);
          if (linkedAppt) {
            return (
              (linkedAppt.professionalId && linkedAppt.professionalId === prof.id) ||
              linkedAppt.professional.trim().toLowerCase() === prof.name.trim().toLowerCase()
            );
          }
        }
        return false;
      });

      const confirmedRevenue = confirmedProfPayments.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      );
      const commissionPayable = Math.round(confirmedRevenue * (rate / 100) * 100) / 100;

      const activeAppts = appointments.filter(
        (a) =>
          a.status !== 'Cancelado' &&
          ((a.professionalId && a.professionalId === prof.id) ||
            a.professional.trim().toLowerCase() === prof.name.trim().toLowerCase())
      );
      const scheduledForecastRevenue = activeAppts.reduce(
        (sum, a) => sum + (Number(a.price) || 0),
        0
      );

      return {
        professionalId: prof.id,
        professionalName: prof.name,
        role: prof.role,
        commissionRate: rate,
        confirmedRevenue,
        confirmedTransactionsCount: confirmedProfPayments.length,
        commissionPayable,
        scheduledForecastRevenue,
        scheduledAppointmentsCount: activeAppts.length,
        monthlyGoal: Number(prof.monthlyGoalDemo) || 0,
      };
    });
}

export function computeComparativeAnalytics(
  transactions: PaymentRecord[],
  appointments: Appointment[],
  clients: ClientProfile[],
  period: '7d' | '30d' | '90d',
  refDateISO: string = getTodayISODate()
): ComparativeAnalytics {
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const curStart = shiftISODate(refDateISO, -days);
  const priorStart = shiftISODate(curStart, -days);

  const curInRange = transactions.filter(
    (t) => t.dateISO >= curStart && t.dateISO <= refDateISO
  );
  const priorInRange = transactions.filter(
    (t) => t.dateISO >= priorStart && t.dateISO < curStart
  );

  const curConfirmedTxs = curInRange.filter((t) => t.status === 'Confirmado');
  const priorConfirmedTxs = priorInRange.filter((t) => t.status === 'Confirmado');
  const curPendingTxs = curInRange.filter((t) => t.status === 'Pendente');
  const curRefundedTxs = curInRange.filter((t) => t.status === 'Estornado');

  const confirmedCurrentRevenue = curConfirmedTxs.reduce(
    (sum, t) => sum + (Number(t.amount) || 0),
    0
  );
  const confirmedPriorRevenue = priorConfirmedTxs.reduce(
    (sum, t) => sum + (Number(t.amount) || 0),
    0
  );
  const pendingCurrentAmount = curPendingTxs.reduce(
    (sum, t) => sum + (Number(t.amount) || 0),
    0
  );
  const refundedCurrentAmount = curRefundedTxs.reduce(
    (sum, t) => sum + (Number(t.amount) || 0),
    0
  );

  const confirmedGrowthPercent =
    confirmedPriorRevenue > 0
      ? Math.round(
          ((confirmedCurrentRevenue - confirmedPriorRevenue) / confirmedPriorRevenue) * 100
        )
      : confirmedCurrentRevenue > 0
      ? 100
      : 0;

  const curApps = appointments.filter((a) => {
    const iso = normalizeAppointmentDateISO(a);
    return iso >= curStart && iso <= refDateISO && a.status !== 'Cancelado';
  });
  const priorApps = appointments.filter((a) => {
    const iso = normalizeAppointmentDateISO(a);
    return iso >= priorStart && iso < curStart && a.status !== 'Cancelado';
  });

  const scheduledForecastRevenue = curApps.reduce(
    (sum, a) => sum + (Number(a.price) || 0),
    0
  );

  const currentAppointmentsCount = curApps.length;
  const priorAppointmentsCount = priorApps.length;
  const appointmentsGrowthPercent =
    priorAppointmentsCount > 0
      ? Math.round(
          ((currentAppointmentsCount - priorAppointmentsCount) / priorAppointmentsCount) * 100
        )
      : currentAppointmentsCount > 0
      ? 100
      : 0;

  const newClientsCount = clients.filter((c) => c.tier === 'Novo').length;

  const serviceMap = new Map<string, { revenue: number; count: number }>();
  curConfirmedTxs.forEach((t) => {
    const existing = serviceMap.get(t.service) || { revenue: 0, count: 0 };
    serviceMap.set(t.service, {
      revenue: existing.revenue + (Number(t.amount) || 0),
      count: existing.count + 1,
    });
  });

  const sortedServices = Array.from(serviceMap.entries())
    .map(([service, val]) => ({
      service,
      revenue: val.revenue,
      count: val.count,
      share:
        confirmedCurrentRevenue > 0
          ? Math.round((val.revenue / confirmedCurrentRevenue) * 100)
          : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    currentRevenue: confirmedCurrentRevenue,
    priorRevenue: confirmedPriorRevenue,
    revenueGrowthPercent: confirmedGrowthPercent,
    confirmedCurrentRevenue,
    confirmedPriorRevenue,
    confirmedGrowthPercent,
    pendingCurrentAmount,
    refundedCurrentAmount,
    scheduledForecastRevenue,
    currentAppointmentsCount,
    priorAppointmentsCount,
    appointmentsGrowthPercent,
    newClientsCount,
    topServices: sortedServices.slice(0, 5),
  };
}
