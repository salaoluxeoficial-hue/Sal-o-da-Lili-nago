import React, { useMemo, useState } from 'react';
import {
  FileBarChart,
  DollarSign,
  TrendingUp,
  Calendar,
  Users,
  Scissors,
  Download,
  Copy,
  Star,
  CheckCircle2,
  BarChart3,
} from 'lucide-react';
import {
  Appointment,
  ClientProfile,
  ExpenseRecord,
  PaymentRecord,
} from '../../types/salon';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { getTodayISODate, normalizeAppointmentDateISO } from '../../utils/bookingUtils';
import { shiftISODate } from '../../utils/financialAnalytics';

interface AdminReportsViewProps {
  appointments: Appointment[];
  paymentRecords?: PaymentRecord[];
  expenses?: ExpenseRecord[];
  clients?: ClientProfile[];
  professionals: Array<{
    id: string;
    name: string;
    role: string;
    revenue: number;
    appointmentsCount: number;
    rating: number;
    avatar: string;
    commissionRate?: number;
  }>;
  clientsCount?: number;
  onNavigateAdmin?: (route: string) => void;
}

export const AdminReportsView: React.FC<AdminReportsViewProps> = ({
  appointments,
  paymentRecords = [],
  expenses = [],
  clients = [],
  professionals,
  clientsCount = 0,
}) => {
  const [period, setPeriod] = useState<'mensal' | 'trimestral' | 'semestral' | 'anual'>('mensal');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const todayISO = getTodayISODate();
  const periodDays =
    period === 'mensal' ? 30 : period === 'trimestral' ? 90 : period === 'semestral' ? 180 : 365;

  const periodStartISO = shiftISODate(todayISO, -periodDays);
  const priorStartISO = shiftISODate(periodStartISO, -periodDays);

  const reportMetrics = useMemo(() => {
    const periodAppointments = appointments.filter((a) => {
      const iso = normalizeAppointmentDateISO(a);
      return iso >= periodStartISO && iso <= todayISO;
    });
    const activeAppointments = periodAppointments.filter((a) => a.status !== 'Cancelado');
    const concludedAppointments = periodAppointments.filter((a) => a.status === 'Concluído');

    const periodAllTxs = paymentRecords.filter(
      (p) => p.dateISO >= periodStartISO && p.dateISO <= todayISO
    );
    const priorAllTxs = paymentRecords.filter(
      (p) => p.dateISO >= priorStartISO && p.dateISO < periodStartISO
    );

    const confirmedTxs = periodAllTxs.filter((p) => p.status === 'Confirmado');
    const priorConfirmedTxs = priorAllTxs.filter((p) => p.status === 'Confirmado');
    const pendingTxs = periodAllTxs.filter((p) => p.status === 'Pendente');
    const refundedTxs = periodAllTxs.filter((p) => p.status === 'Estornado');

    const totalRevenue = confirmedTxs.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const priorRevenue = priorConfirmedTxs.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const pendingAmount = pendingTxs.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const refundedAmount = refundedTxs.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const scheduledForecast = activeAppointments.reduce((sum, a) => sum + (Number(a.price) || 0), 0);

    const revenueGrowth =
      priorRevenue > 0
        ? Math.round(((totalRevenue - priorRevenue) / priorRevenue) * 100)
        : totalRevenue > 0
        ? 100
        : 0;

    const totalExpenses = expenses
      .filter((e) => e.dateISO >= periodStartISO && e.dateISO <= todayISO && e.status === 'Paga')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const totalAppointmentsCount = activeAppointments.length;
    const priorAppointmentsCount = appointments.filter((a) => {
      const iso = normalizeAppointmentDateISO(a);
      return iso >= priorStartISO && iso < periodStartISO && a.status !== 'Cancelado';
    }).length;

    const completionRate =
      periodAppointments.length > 0
        ? Math.round((concludedAppointments.length / periodAppointments.length) * 100)
        : 0;

    const avgTicket =
      confirmedTxs.length > 0
        ? Math.round(totalRevenue / confirmedTxs.length)
        : 0;

    const newClients = clients.filter((c) => c.tier === 'Novo').length;
    const recurringClients = Math.max(0, (clientsCount || clients.length) - newClients);

    // Top services based strictly on confirmed payment_records in period
    const serviceMap = new Map<string, { count: number; revenue: number }>();
    confirmedTxs.forEach((p) => {
      const current = serviceMap.get(p.service) ?? { count: 0, revenue: 0 };
      serviceMap.set(p.service, {
        count: current.count + 1,
        revenue: current.revenue + (Number(p.amount) || 0),
      });
    });

    const totalSvcRev = Array.from(serviceMap.values()).reduce((s, v) => s + v.revenue, 0);
    const topServices = Array.from(serviceMap.entries())
      .map(([name, val]) => ({
        name,
        count: val.count,
        revenue: val.revenue,
        share: totalSvcRev > 0 ? Math.round((val.revenue / totalSvcRev) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      totalRevenue,
      priorRevenue,
      pendingAmount,
      refundedAmount,
      scheduledForecast,
      revenueGrowth,
      totalExpenses,
      netResult: totalRevenue - totalExpenses,
      totalAppointmentsCount,
      priorAppointmentsCount,
      completionRate,
      avgTicket,
      newClients,
      recurringClients,
      topServices,
      confirmedTxs,
    };
  }, [appointments, paymentRecords, expenses, clients, clientsCount, periodStartISO, priorStartISO, todayISO]);

  const apptById = useMemo(() => {
    const map = new Map<string, Appointment>();
    appointments.forEach((a) => map.set(a.id, a));
    return map;
  }, [appointments]);

  const handleExportCSV = () => {
    const csvHeader = 'Categoria,Indicador,Valor,Periodo\n';
    const csvRows = [
      `Financeiro,Receita Confirmada (Caixa),R$ ${reportMetrics.totalRevenue},${period}`,
      `Financeiro,Comandas Pendentes,R$ ${reportMetrics.pendingAmount},${period}`,
      `Financeiro,Estornos no Periodo,R$ ${reportMetrics.refundedAmount},${period}`,
      `Financeiro,Previsao em Agenda,R$ ${reportMetrics.scheduledForecast},${period}`,
      `Financeiro,Despesas Pagas,R$ ${reportMetrics.totalExpenses},${period}`,
      `Financeiro,Resultado Liquido Real,R$ ${reportMetrics.netResult},${period}`,
      `Operacional,Atendimentos Ativos,${reportMetrics.totalAppointmentsCount},${period}`,
      `Operacional,Taxa de Conclusao,${reportMetrics.completionRate}%,${period}`,
      `Comercial,Ticket Medio Liquidado,R$ ${reportMetrics.avgTicket},${period}`,
      `Clientes,Novos Clientes,${reportMetrics.newClients},${period}`,
      `Clientes,Clientes Recorrentes,${reportMetrics.recurringClients},${period}`,
    ].join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `relatorio-salao-da-lili-${period}-${todayISO}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNotice('Relatório em CSV gerado com os dados financeiros confirmados do período.');
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  const handleCopySummary = async () => {
    const text = [
      `SALÃO DA LILI — RESUMO GERENCIAL (${period.toUpperCase()} · ${todayISO})`,
      `Receita Confirmada (Caixa): R$ ${reportMetrics.totalRevenue.toLocaleString('pt-BR')}`,
      `Comandas Pendentes: R$ ${reportMetrics.pendingAmount.toLocaleString('pt-BR')}`,
      `Estornos: R$ ${reportMetrics.refundedAmount.toLocaleString('pt-BR')}`,
      `Previsão em Agenda: R$ ${reportMetrics.scheduledForecast.toLocaleString('pt-BR')}`,
      `Despesas Liquidadas: R$ ${reportMetrics.totalExpenses.toLocaleString('pt-BR')}`,
      `Resultado Líquido Real: R$ ${reportMetrics.netResult.toLocaleString('pt-BR')}`,
      `Atendimentos Ativos: ${reportMetrics.totalAppointmentsCount}`,
      `Ticket Médio Liquidado: R$ ${reportMetrics.avgTicket.toLocaleString('pt-BR')}`,
      `Base de Clientes: ${clientsCount || clients.length}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setExportNotice('Resumo executivo copiado para a área de transferência.');
    } catch {
      setExportNotice('Não foi possível copiar automaticamente; utilize o botão Exportar CSV.');
    }
    window.setTimeout(() => setExportNotice(null), 4000);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-900/60 to-zinc-950 p-6 rounded-2xl border border-[#e5c484]/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] text-xs font-semibold uppercase tracking-wider mb-2">
            <FileBarChart className="w-3.5 h-3.5" />
            <span>Relatórios Gerenciais</span>
          </div>
          <h2 className="font-serif text-2xl text-white tracking-wide">
            Relatórios Estratégicos &amp; Faturamento
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-xl">
            Indicadores separados entre receitas liquidadas em caixa, previsão em agenda, despesas pagas e comissões reais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/30 hover:border-[#e5c484] text-xs text-[#e5c484] font-medium transition-all cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            <span>Copiar Resumo</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 hover:brightness-110 text-black text-xs font-semibold transition-all cursor-pointer shadow-md"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center justify-between">
          <span>{exportNotice}</span>
          <button type="button" onClick={() => setExportNotice(null)} className="text-emerald-400 hover:underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* PERIOD TOGGLE */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs text-zinc-400 font-medium">Janela de Análise Real:</span>
        <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 self-start sm:self-auto">
          {(['mensal', 'trimestral', 'semestral', 'anual'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                period === p
                  ? 'bg-gradient-to-r from-[#e5c484] to-amber-500 text-black shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {p === 'mensal' && '30 Dias'}
              {p === 'trimestral' && '90 Dias'}
              {p === 'semestral' && '180 Dias'}
              {p === 'anual' && '365 Dias'}
            </button>
          ))}
        </div>
      </div>

      {/* 4 CORE REPORT KPI TILES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Receita Confirmada (Caixa)</span>
            <DollarSign className="w-4 h-4 text-[#e5c484]" />
          </div>
          <p className="font-serif text-2xl font-bold text-white tabular-nums">
            R$ {reportMetrics.totalRevenue.toLocaleString('pt-BR')}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-emerald-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>
              {reportMetrics.revenueGrowth >= 0
                ? `+${reportMetrics.revenueGrowth}% vs período anterior`
                : `${reportMetrics.revenueGrowth}% vs período anterior`}
            </span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Atendimentos &amp; Previsão</span>
            <Calendar className="w-4 h-4 text-amber-300" />
          </div>
          <p className="font-serif text-2xl font-bold text-white tabular-nums">
            {reportMetrics.totalAppointmentsCount}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {reportMetrics.completionRate}% concluído · Previsto R${' '}
              {reportMetrics.scheduledForecast.toLocaleString('pt-BR')}
            </span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Ticket Médio Liquidado</span>
            <DollarSign className="w-4 h-4 text-blue-400" />
          </div>
          <p className="font-serif text-2xl font-bold text-white tabular-nums">
            R$ {reportMetrics.avgTicket.toLocaleString('pt-BR')}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <span>Resultado líquido real: R$ {reportMetrics.netResult.toLocaleString('pt-BR')}</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Base de Clientes</span>
            <Users className="w-4 h-4 text-[#e5c484]" />
          </div>
          <p className="font-serif text-2xl font-bold text-white tabular-nums">
            {clientsCount || clients.length}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-[#e5c484]">
            <span>
              {reportMetrics.newClients} novo(s) · {reportMetrics.recurringClients} recorrente(s)
            </span>
          </div>
        </div>
      </div>

      {/* COMPARATIVO & SERVIÇOS MAIS FATURADOS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="pb-4 border-b border-zinc-800/80">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#e5c484]" />
              <span>Comparativo Real entre Ciclos</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Comparação exclusiva de pagamentos confirmados no ciclo vs ciclo anterior de {periodDays} dias
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Receita Confirmada</span>
                <span className="text-white font-mono font-semibold">
                  R$ {reportMetrics.totalRevenue.toLocaleString('pt-BR')} vs R${' '}
                  {reportMetrics.priorRevenue.toLocaleString('pt-BR')}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Comandas Pendentes / Estornos</span>
                <span className="text-amber-300 font-mono font-semibold">
                  R$ {reportMetrics.pendingAmount.toLocaleString('pt-BR')} pend. · R${' '}
                  {reportMetrics.refundedAmount.toLocaleString('pt-BR')} est.
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Atendimentos</span>
                <span className="text-white font-mono font-semibold">
                  {reportMetrics.totalAppointmentsCount} vs {reportMetrics.priorAppointmentsCount}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Despesas Pagas no Período</span>
                <span className="text-rose-300 font-mono font-semibold">
                  R$ {reportMetrics.totalExpenses.toLocaleString('pt-BR')}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="pb-4 border-b border-zinc-800/80">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Scissors className="w-4 h-4 text-[#e5c484]" />
              <span>Serviços Mais Faturados (Caixa)</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Baseado exclusivamente nos recebimentos confirmados do período
            </p>
          </div>

          {reportMetrics.topServices.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">
              Nenhum recebimento confirmado no período selecionado.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/60">
              {reportMetrics.topServices.map((svc, idx) => (
                <div key={svc.name} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-zinc-800 text-zinc-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-white font-medium truncate">{svc.name}</p>
                      <p className="text-[10px] text-zinc-500">{svc.count} pagamento(s)</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[#e5c484] font-mono font-semibold">
                      R$ {svc.revenue.toLocaleString('pt-BR')}
                    </p>
                    <p className="text-[10px] text-zinc-400">{svc.share}% do total</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PRODUTIVIDADE REAL DA EQUIPE */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
        <div className="pb-4 border-b border-zinc-800/80">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#e5c484]" />
            <span>Produtividade &amp; Repasse Confirmado por Profissional</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Comissões calculadas exclusivamente sobre pagamentos confirmados no período (previsões de agenda exibidas à parte)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="pb-3 pl-2">Profissional</th>
                <th className="pb-3">Especialidade</th>
                <th className="pb-3 text-center">Atendimentos</th>
                <th className="pb-3 text-center">Avaliação</th>
                <th className="pb-3 text-right">Receita Liquidada</th>
                <th className="pb-3 text-right pr-2">Comissão Confirmada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {professionals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500">
                    Nenhum profissional cadastrado.
                  </td>
                </tr>
              ) : (
                professionals.map((prof) => {
                  const commissionRate = prof.commissionRate ?? 40;
                  const profApps = appointments.filter((a) => {
                    const iso = normalizeAppointmentDateISO(a);
                    return (
                      iso >= periodStartISO &&
                      iso <= todayISO &&
                      a.status !== 'Cancelado' &&
                      ((a.professionalId && a.professionalId === prof.id) ||
                        a.professional.toLowerCase() === prof.name.toLowerCase())
                    );
                  });
                  const forecastRev = profApps.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
                  const confirmedProfPayments = reportMetrics.confirmedTxs.filter((pay) => {
                    if (pay.professionalId && pay.professionalId === prof.id) return true;
                    if (pay.appointmentId) {
                      const linked = apptById.get(pay.appointmentId);
                      if (linked) {
                        return (
                          (linked.professionalId && linked.professionalId === prof.id) ||
                          linked.professional.toLowerCase() === prof.name.toLowerCase()
                        );
                      }
                    }
                    return false;
                  });
                  const confirmedRev = confirmedProfPayments.reduce(
                    (sum, p) => sum + (Number(p.amount) || 0),
                    0
                  );
                  const commissionAmount =
                    Math.round(((confirmedRev * commissionRate) / 100) * 100) / 100;

                  return (
                    <tr key={prof.id} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="py-3 pl-2 flex items-center gap-3">
                        <AvatarWithFallback src={prof.avatar} alt={prof.name} sizeClass="w-9 h-9" />
                        <span className="font-semibold text-white">{prof.name}</span>
                      </td>
                      <td className="py-3 text-zinc-400">{prof.role}</td>
                      <td className="py-3 text-center text-zinc-200 font-mono font-medium">
                        {profApps.length}
                      </td>
                      <td className="py-3 text-center">
                        <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                          <Star className="w-3 h-3 fill-amber-300" />
                          {prof.rating.toFixed(1)}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono">
                        <span className="font-semibold text-[#e5c484] block">
                          R$ {confirmedRev.toLocaleString('pt-BR')}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          Previsto agenda: R$ {forecastRev.toLocaleString('pt-BR')}
                        </span>
                      </td>
                      <td className="py-3 text-right pr-2 font-mono font-semibold text-emerald-400">
                        R$ {commissionAmount.toLocaleString('pt-BR')} ({commissionRate}%)
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
