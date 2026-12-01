import React, { useState, useMemo } from 'react';
import {
  DollarSign,
  Users,
  CalendarDays,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Scissors,
  ArrowUpRight,
  Sparkles,
  CheckCircle2,
  Clock,
  Activity,
  FileBarChart,
  AlertCircle,
  Eye,
  X,
  Wallet,
  ArrowDownRight,
  Boxes,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  AdminRoute,
  AdminVisualSettings,
  Appointment,
  AuthSession,
  ClientProfile,
  PaymentRecord,
  ExpenseRecord,
  StockItem,
} from '../../types/salon';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { ImageWithFallback } from '../ImageWithFallback';
import {
  computeFinancialWallet,
  generateRechartsData,
  computeComparativeAnalytics,
} from '../../utils/financialAnalytics';
import { getTodayISODate } from '../../utils/bookingUtils';
import { PORTRAIT_PRESETS } from '../../data/mockSalonData';

interface AdminProfessionalSummary {
  id: string;
  name: string;
  role: string;
  revenue: number;
  appointmentsCount: number;
  rating: number;
  goal: number;
  avatar: string;
}

interface AdminDashboardViewProps {
  appointments: Appointment[];
  transactions?: PaymentRecord[];
  expenses?: ExpenseRecord[];
  stockItems?: StockItem[];
  waitlistCount?: number;
  pendingProfessionalsCount?: number;
  appointmentFilter?: string;
  onChangeAppointmentFilter?: (filter: string) => void;
  professionals: AdminProfessionalSummary[];
  clientsCount?: number;
  adminVisual?: AdminVisualSettings;
  onNavigateAdmin: (route: AdminRoute) => void;
  authSession?: AuthSession;
  clients?: ClientProfile[];
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  appointments,
  transactions = [],
  expenses = [],
  stockItems = [],
  waitlistCount = 0,
  pendingProfessionalsCount = 0,
  clientsCount = 0,
  adminVisual,
  onNavigateAdmin,
  clients = [],
}) => {
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const [showComparisonLine, setShowComparisonLine] = useState(true);
  const [isDirectorModalOpen, setIsDirectorModalOpen] = useState(false);

  const todayISO = getTodayISODate();
  const periodDays = period === '7d' ? 7 : period === '30d' ? 30 : 90;

  const wallet = useMemo(() => {
    return computeFinancialWallet(transactions, expenses, periodDays, todayISO);
  }, [transactions, expenses, periodDays, todayISO]);

  const chartData = useMemo(() => {
    return generateRechartsData(transactions, period, todayISO);
  }, [transactions, period, todayISO]);

  const comparative = useMemo(() => {
    return computeComparativeAnalytics(transactions, appointments, clients, period, todayISO);
  }, [transactions, appointments, clients, period, todayISO]);

  const hasChartRevenue = useMemo(
    () => chartData.some((d) => d.faturamento > 0 || d.periodoAnterior > 0),
    [chartData]
  );

  const maxDataValue = useMemo(() => {
    const maxVal = Math.max(
      ...chartData.map((d) => Math.max(d.faturamento, d.periodoAnterior)),
      100
    );
    return Math.ceil(maxVal * 1.15);
  }, [chartData]);

  const lowStockCount = useMemo(
    () => stockItems.filter((item) => item.status !== 'Adequado').length,
    [stockItems]
  );

  const CustomTooltip = ({ active, payload, label }: {
    active?: boolean;
    payload?: Array<{ payload: { fullDate?: string; faturamento?: number; recebido?: number; periodoAnterior?: number } }>;
    label?: string;
  }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const prior = data.periodoAnterior || 0;
      const current = data.faturamento || 0;
      const variation =
        prior > 0
          ? Math.round(((current - prior) / prior) * 100)
          : current > 0
          ? 100
          : 0;

      return (
        <div className="bg-zinc-950/95 border border-[#e5c484]/40 p-3.5 rounded-2xl shadow-2xl backdrop-blur-md text-xs space-y-2 min-w-[200px]">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
            <span className="font-semibold text-white tracking-wide">
              {data.fullDate || label}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Faturamento:</span>
              <span className="font-mono font-bold text-[#e5c484]">
                R$ {current.toLocaleString('pt-BR')}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 text-[11px]">
              <span className="text-zinc-400">Liquidado em Caixa:</span>
              <span className="font-mono text-emerald-400 font-semibold">
                R$ {(data.recebido || 0).toLocaleString('pt-BR')}
              </span>
            </div>

            {showComparisonLine && (
              <div className="flex items-center justify-between gap-3 text-[11px] pt-1 border-t border-zinc-900 text-zinc-500">
                <span>Ciclo Anterior:</span>
                <span className="font-mono text-zinc-300">
                  R$ {prior.toLocaleString('pt-BR')}
                </span>
              </div>
            )}
          </div>

          {showComparisonLine && prior > 0 && (
            <div className="pt-1.5 border-t border-zinc-900 flex items-center justify-between text-[11px]">
              <span className="text-zinc-500">Oscilação:</span>
              <span
                className={`font-mono font-semibold flex items-center gap-0.5 ${
                  variation >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {variation >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {variation >= 0 ? `+${variation}%` : `${variation}%`}
              </span>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* 1. EXECUTIVE DIRECTOR BANNER */}
      {adminVisual && (
        <div className="rounded-2xl overflow-hidden border border-[#e5c484]/25 bg-zinc-900/60 relative group shadow-xl">
          <div className="h-32 sm:h-36 w-full bg-zinc-950 relative">
            <ImageWithFallback
              src={adminVisual.adminBanner}
              alt="Banner Executivo do Salão da Lili"
              adjustment={adminVisual.adminBannerAdjustment}
              className="w-full h-full object-cover opacity-70 group-hover:scale-[1.01] transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/20" />

            <div className="absolute inset-0 px-5 sm:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsDirectorModalOpen(true)}
                  className="relative group/avatar cursor-pointer shrink-0 rounded-2xl p-0.5 transition-transform active:scale-95"
                  title="Visualizar perfil da diretoria"
                >
                  <AvatarWithFallback
                    src={adminVisual.adminAvatar}
                    alt={adminVisual.adminName}
                    adjustment={adminVisual.adminAvatarAdjustment}
                    sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                  />
                  <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover/avatar:opacity-100 flex items-center justify-center transition-opacity text-[#e5c484]">
                    <Eye className="w-5 h-5" />
                  </div>
                </button>

                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-[0.25em] text-[#e5c484] font-semibold block">
                    Diretoria Executiva
                  </span>
                  <h3 className="font-serif text-lg sm:text-2xl text-white truncate font-normal tracking-wide mt-0.5">
                    {adminVisual.adminName}
                  </h3>
                  <p className="text-xs text-[#dfd0c3] truncate font-light">
                    {adminVisual.adminRole} · Salão da Lili
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateAdmin('meu-perfil')}
                  className="px-4 py-2 min-h-[38px] rounded-xl bg-zinc-950/85 hover:bg-zinc-900 border border-[#e5c484]/40 hover:border-[#e5c484] text-xs text-[#e5c484] font-medium backdrop-blur-md cursor-pointer shrink-0 transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Meu Perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateAdmin('experiencia-3d')}
                  className="px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#e5c484]/20 to-amber-500/20 hover:from-[#e5c484]/30 hover:to-amber-500/30 border border-[#e5c484]/40 text-xs text-[#e5c484] font-semibold backdrop-blur-md cursor-pointer shrink-0 transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#e5c484]" />
                  <span className="hidden md:inline">Experiência 3D</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTION ALERTS (only when real pending items exist) */}
      {(pendingProfessionalsCount > 0 || lowStockCount > 0 || waitlistCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {pendingProfessionalsCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateAdmin('profissionais')}
              className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-amber-500/15"
            >
              <div>
                <p className="text-xs font-semibold text-amber-300">
                  {pendingProfessionalsCount} solicitação(ões) de equipe
                </p>
                <p className="text-[11px] text-amber-200/80">Aguardando aprovação administrativa</p>
              </div>
              <ArrowUpRight className="w-4 h-4 text-amber-300 shrink-0" />
            </button>
          )}
          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateAdmin('estoque')}
              className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-rose-500/15"
            >
              <div>
                <p className="text-xs font-semibold text-rose-300">
                  {lowStockCount} item(ns) com estoque baixo
                </p>
                <p className="text-[11px] text-rose-200/80">Abrir controle de estoque</p>
              </div>
              <Boxes className="w-4 h-4 text-rose-300 shrink-0" />
            </button>
          )}
          {waitlistCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigateAdmin('agenda')}
              className="p-3.5 rounded-xl bg-[#e5c484]/10 border border-[#e5c484]/35 text-left flex items-center justify-between gap-3 cursor-pointer hover:bg-[#e5c484]/15"
            >
              <div>
                <p className="text-xs font-semibold text-[#e5c484]">
                  {waitlistCount} cliente(s) na lista de espera
                </p>
                <p className="text-[11px] text-zinc-300">Abrir Agenda para encaixes</p>
              </div>
              <CalendarDays className="w-4 h-4 text-[#e5c484] shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* MODAL: DETALHES DO PERFIL DA DIRETORIA */}
      {isDirectorModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setIsDirectorModalOpen(false)}
        >
          <div
            className="bg-zinc-950 border border-[#e5c484]/40 rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsDirectorModalOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative mx-auto w-28 h-28 rounded-2xl overflow-hidden border-2 border-[#e5c484] shadow-xl">
              <ImageWithFallback
                src={adminVisual?.adminAvatar || PORTRAIT_PRESETS[0].url}
                alt={adminVisual?.adminName ?? 'Lili Andrade'}
                adjustment={adminVisual?.adminAvatarAdjustment}
                className="w-full h-full object-cover"
              />
            </div>

            <div>
              <h3 className="font-serif text-xl text-white font-normal">
                {adminVisual?.adminName ?? 'Lili Andrade'}
              </h3>
              <p className="text-xs text-[#e5c484] font-medium mt-0.5">
                {adminVisual?.adminRole ?? 'Diretoria & Gestão'}
              </p>
              <p className="text-[11px] text-zinc-400 mt-2 leading-relaxed">
                Direção geral, curadoria de serviços, gestão de equipe e acompanhamento financeiro do Salão da Lili.
              </p>
            </div>

            <div className="pt-3 border-t border-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setIsDirectorModalOpen(false);
                  onNavigateAdmin('meu-perfil');
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold cursor-pointer shadow-md hover:brightness-110"
              >
                Gerenciar Perfil Completo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FILTER & PERIOD SELECTOR TOOLBAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/60 border border-zinc-800/80 p-4 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[#e5c484]" />
          <div>
            <h4 className="text-xs font-semibold text-white">Indicadores Financeiros &amp; Operacionais</h4>
            <p className="text-[11px] text-zinc-400">
              {period === '7d' && 'Consolidado dos últimos 7 dias'}
              {period === '30d' && 'Consolidado dos últimos 30 dias'}
              {period === '90d' && 'Consolidado dos últimos 90 dias'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowComparisonLine((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              showComparisonLine
                ? 'bg-zinc-800 border-[#e5c484]/40 text-[#e5c484]'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500'
            }`}
          >
            {showComparisonLine ? 'Comparativo Ativo' : 'Comparativo Oculto'}
          </button>

          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            {(['7d', '30d', '90d'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  period === p
                    ? 'bg-gradient-to-r from-[#e5c484] to-amber-500 text-black shadow-md'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {p === '7d' && '7 Dias'}
                {p === '30d' && '30 Dias'}
                {p === '90d' && '90 Dias'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. CARTEIRA FINANCEIRA EXECUTIVA */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#e5c484]" />
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
              Carteira Financeira
            </h3>
          </div>
          <span className="text-[11px] text-[#b8a394]">
            Saldo Disponível = Recebido Liquidado − Despesas Pagas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateAdmin('financeiro')}
            className="bg-zinc-900/60 border border-emerald-500/30 hover:border-emerald-400/50 p-5 rounded-2xl text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-400 uppercase tracking-wider">
                Recebido &amp; Liquidado
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-2xl font-serif font-semibold text-white tracking-tight tabular-nums">
                R$ {wallet.totalRecebido.toLocaleString('pt-BR')}
              </h3>
              <p className="text-[11px] text-zinc-400 mt-2">Pagamentos confirmados no ciclo</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateAdmin('pagamentos')}
            className="bg-zinc-900/60 border border-amber-500/30 hover:border-amber-400/50 p-5 rounded-2xl text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-300 uppercase tracking-wider">
                Comandas Pendentes
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-300">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-2xl font-serif font-semibold text-amber-300 tracking-tight tabular-nums">
                R$ {wallet.totalPendente.toLocaleString('pt-BR')}
              </h3>
              <p className="text-[11px] text-zinc-500 mt-2">Aguardando quitação</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateAdmin('financeiro')}
            className="bg-zinc-900/60 border border-zinc-800/80 hover:border-zinc-700 p-5 rounded-2xl text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Despesas do Ciclo
              </span>
              <div className="w-9 h-9 rounded-xl bg-zinc-800 flex items-center justify-center text-zinc-300">
                <ArrowDownRight className="w-4 h-4 text-rose-400" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-2xl font-serif font-semibold text-white tracking-tight tabular-nums">
                R$ {wallet.despesasPagas.toLocaleString('pt-BR')}
              </h3>
              <p className="text-[11px] text-zinc-500 mt-2">
                R$ {wallet.despesasPendentes.toLocaleString('pt-BR')} a vencer
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateAdmin('financeiro')}
            className="bg-gradient-to-br from-zinc-900/90 via-zinc-900/60 to-zinc-950 border border-[#e5c484]/40 hover:border-[#e5c484] p-5 rounded-2xl text-left shadow-lg transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#e5c484] uppercase tracking-wider font-semibold">
                Saldo Líquido
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-300">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-2xl font-serif font-bold text-white tracking-tight tabular-nums">
                R$ {wallet.saldoDisponivel.toLocaleString('pt-BR')}
              </h3>
              <p className="text-[11px] text-emerald-400 font-medium mt-2">
                {wallet.taxaLiquidez}% margem sobre recebido
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* 3. GRÁFICO ANALÍTICO DE FATURAMENTO */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#e5c484]" />
              <h3 className="text-sm font-semibold text-white">Curva de Faturamento Real</h3>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Valores acumulados conforme registros financeiros confirmados e comandas do período.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#e5c484]" />
              <span className="text-zinc-300 font-medium">Ciclo Atual</span>
            </div>
            {showComparisonLine && (
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-zinc-400" />
                <span className="text-zinc-500">Ciclo Anterior</span>
              </div>
            )}
          </div>
        </div>

        <div className="w-full h-72 sm:h-80 pt-2">
          {!hasChartRevenue ? (
            <div className="w-full h-full flex flex-col items-center justify-center text-center text-zinc-500 text-xs space-y-2 border border-dashed border-zinc-800 rounded-2xl">
              <AlertCircle className="w-8 h-8 text-zinc-600" />
              <p className="text-zinc-300 font-medium">Sem movimentações financeiras registradas neste ciclo</p>
              <p className="max-w-md text-zinc-500">
                Quando houver agendamentos pagos ou comandas lançadas no módulo Financeiro, o gráfico exibirá os valores reais automaticamente.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldAreaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e5c484" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#e5c484" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="#52525b"
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  axisLine={{ stroke: '#27272a' }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#52525b"
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  axisLine={{ stroke: '#27272a' }}
                  tickLine={false}
                  domain={[0, maxDataValue]}
                  tickFormatter={(val) => `R$${val}`}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="faturamento"
                  name="Faturamento Real"
                  stroke="#e5c484"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#goldAreaGradient)"
                  dot={{ r: 3, fill: '#e5c484', stroke: '#09090b', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#fcd34d', stroke: '#09090b', strokeWidth: 2 }}
                  isAnimationActive={true}
                  animationDuration={800}
                />
                {showComparisonLine && (
                  <Line
                    type="monotone"
                    dataKey="periodoAnterior"
                    name="Período Anterior"
                    stroke="#71717a"
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                    dot={false}
                    activeDot={{ r: 4, fill: '#a1a1aa' }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="pt-3 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-zinc-400 gap-2">
          <div className="flex items-center gap-3">
            <span>
              Faturamento do Período:{' '}
              <strong className="text-white font-medium">
                R$ {wallet.totalFaturado.toLocaleString('pt-BR')}
              </strong>
            </span>
            <span className="text-zinc-600">|</span>
            <span>
              Recebido:{' '}
              <strong className="text-emerald-400 font-medium">
                R$ {wallet.totalRecebido.toLocaleString('pt-BR')}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-500">Comparativo ao ciclo anterior:</span>
            <span
              className={`font-semibold font-mono ${
                comparative.revenueGrowthPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {comparative.revenueGrowthPercent >= 0
                ? `+${comparative.revenueGrowthPercent}%`
                : `${comparative.revenueGrowthPercent}%`}
            </span>
          </div>
        </div>
      </div>

      {/* 4. COMPARATIVO & SERVIÇOS MAIS FATURADOS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#e5c484]" />
              <span>Resumo Operacional entre Ciclos</span>
            </h4>
            <span className="text-[11px] text-[#b8a394]">
              {period === '7d' ? '7 dias' : period === '30d' ? '30 dias' : '90 dias'}
            </span>
          </div>

          <div className="space-y-4 pt-2">
            <div className="p-3.5 bg-zinc-950/70 border border-zinc-800/70 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Receita Registrada</span>
                <span
                  className={`font-mono font-semibold ${
                    comparative.revenueGrowthPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {comparative.revenueGrowthPercent >= 0
                    ? `+${comparative.revenueGrowthPercent}%`
                    : `${comparative.revenueGrowthPercent}%`}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-serif font-bold text-white">
                  R$ {comparative.currentRevenue.toLocaleString('pt-BR')}
                </span>
                <span className="text-xs text-zinc-500 font-mono">
                  Anterior: R$ {comparative.priorRevenue.toLocaleString('pt-BR')}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-zinc-950/70 border border-zinc-800/70 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Agendamentos Ativos</span>
                <span
                  className={`font-mono font-semibold ${
                    comparative.appointmentsGrowthPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {comparative.appointmentsGrowthPercent >= 0
                    ? `+${comparative.appointmentsGrowthPercent}%`
                    : `${comparative.appointmentsGrowthPercent}%`}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-serif font-bold text-white">
                  {comparative.currentAppointmentsCount} atendimento(s)
                </span>
                <span className="text-xs text-zinc-500 font-mono">
                  Anterior: {comparative.priorAppointmentsCount}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-zinc-950/70 border border-zinc-800/70 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Clientes Cadastrados</span>
                <button
                  type="button"
                  onClick={() => onNavigateAdmin('clientes')}
                  className="text-[#e5c484] hover:underline font-medium cursor-pointer"
                >
                  Ver base
                </button>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-serif font-bold text-white">{clientsCount} clientes</span>
                <span className="text-xs text-[#e5c484] font-medium">
                  {comparative.newClientsCount} novo(s)
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Scissors className="w-4 h-4 text-[#e5c484]" />
              <span>Serviços com Maior Receita Real</span>
            </h4>
            <button
              type="button"
              onClick={() => onNavigateAdmin('servicos')}
              className="text-[11px] text-[#e5c484] hover:underline cursor-pointer"
            >
              Abrir Catálogo
            </button>
          </div>

          <div className="space-y-3 pt-2">
            {comparative.topServices.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                Nenhum atendimento faturado registrado neste período.
              </div>
            ) : (
              comparative.topServices.map((svc, idx) => (
                <div key={svc.service} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-zinc-800 text-[10px] font-bold text-[#e5c484] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-zinc-200 font-medium truncate">{svc.service}</span>
                      <span className="text-zinc-500 text-[11px]">({svc.count}x)</span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-mono font-semibold text-white">
                        R$ {svc.revenue.toLocaleString('pt-BR')}
                      </span>
                      <span className="text-[10px] text-zinc-500 ml-2 font-mono">{svc.share}%</span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-600 via-amber-500 to-[#e5c484] rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, svc.share)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 5. ATALHOS DEDICADOS (CADA CARTÃO ABRE APENAS SEU PRÓPRIO MÓDULO) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateAdmin('agenda')}
          className="p-4 bg-zinc-900/60 border border-zinc-800 hover:border-[#e5c484]/40 rounded-2xl text-left transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <CalendarDays className="w-4 h-4 text-[#e5c484]" />
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white transition-colors" />
          </div>
          <p className="text-xs font-semibold text-white mt-2">Agenda do Salão</p>
          <p className="text-[10px] text-zinc-400">Horários e fila de espera</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateAdmin('financeiro')}
          className="p-4 bg-zinc-900/60 border border-zinc-800 hover:border-[#e5c484]/40 rounded-2xl text-left transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <DollarSign className="w-4 h-4 text-[#e5c484]" />
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white transition-colors" />
          </div>
          <p className="text-xs font-semibold text-white mt-2">Módulo Financeiro</p>
          <p className="text-[10px] text-zinc-400">Comandas e despesas</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateAdmin('estoque')}
          className="p-4 bg-zinc-900/60 border border-zinc-800 hover:border-[#e5c484]/40 rounded-2xl text-left transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <Boxes className="w-4 h-4 text-[#e5c484]" />
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white transition-colors" />
          </div>
          <p className="text-xs font-semibold text-white mt-2">Controle de Estoque</p>
          <p className="text-[10px] text-zinc-400">{stockItems.length} itens cadastrados</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateAdmin('relatorios')}
          className="p-4 bg-zinc-900/60 border border-zinc-800 hover:border-[#e5c484]/40 rounded-2xl text-left transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <FileBarChart className="w-4 h-4 text-[#e5c484]" />
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white transition-colors" />
          </div>
          <p className="text-xs font-semibold text-white mt-2">Relatórios</p>
          <p className="text-[10px] text-zinc-400">Exportação CSV real</p>
        </button>
      </div>
    </div>
  );
};
