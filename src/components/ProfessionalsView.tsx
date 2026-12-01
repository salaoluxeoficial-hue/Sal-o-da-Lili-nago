import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Scissors,
  Star,
  Clock,
  DollarSign,
  Plus,
  X,
  Check,
  CalendarDays,
  Phone,
  Mail,
  Sparkles,
  Pause,
  Play,
  Trash2,
  AlertTriangle,
  Trophy,
  Award,
  TrendingUp,
  BarChart3,
  UserCheck,
  XCircle,
  Loader2,
} from 'lucide-react';
import {
  Appointment,
  ImageAdjustment,
  PendingProfessionalRequest,
  ProfessionalProfile,
  ProfessionalStatus,
} from '../types/salon';
import { PORTRAIT_PRESETS, SALON_HERO_IMAGE } from '../data/mockSalonData';
import { AvatarWithFallback } from './AvatarWithFallback';
import { MediaUploadControl } from './media/MediaUploadControl';
import { ConfirmModal } from './modals/ConfirmModal';

interface ProfessionalsViewProps {
  professionals: ProfessionalProfile[];
  appointments?: Appointment[];
  pendingRequests?: PendingProfessionalRequest[];
  onApprovePendingProfessional?: (
    userId: string,
    commissionRate: number
  ) => Promise<{ ok: boolean; message: string }>;
  onRejectPendingProfessional?: (userId: string) => Promise<{ ok: boolean; message: string }>;
  onAddProfessional: (
    prof: ProfessionalProfile & { password?: string }
  ) => Promise<{ ok: boolean; message?: string } | void> | void;
  onUpdateStatus: (profId: string, status: ProfessionalStatus) => void;
  onUpdateProfessional?: (profId: string, patch: Partial<ProfessionalProfile>) => void;
  onDeleteProfessional: (profId: string) => void;
  globalSearch?: string;
}

const STATUS_OPTIONS: Array<'Todos' | ProfessionalStatus> = [
  'Todos',
  'Disponível',
  'Em Atendimento',
  'Pausa',
  'Folga',
];

export const ProfessionalsView: React.FC<ProfessionalsViewProps> = ({
  professionals,
  appointments = [],
  pendingRequests = [],
  onApprovePendingProfessional,
  onRejectPendingProfessional,
  onAddProfessional,
  onUpdateStatus,
  onUpdateProfessional,
  onDeleteProfessional,
  globalSearch = '',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | ProfessionalStatus>('Todos');
  const [selectedProfId, setSelectedProfId] = useState<string | null>(professionals[0]?.id ?? null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isSubmittingProf, setIsSubmittingProf] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [deleteConfirmProf, setDeleteConfirmProf] = useState<ProfessionalProfile | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PendingProfessionalRequest | null>(null);
  const [approvalCommissions, setApprovalCommissions] = useState<Record<string, number>>({});
  const [pendingActionFeedback, setPendingActionFeedback] = useState<string | null>(null);
  const [showRankingSection, setShowRankingSection] = useState(true);

  // Form state for visual professional registration
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState('Hair Stylist & Colorista');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formSpecialties, setFormSpecialties] = useState('Corte Feminino, Coloração, Escova');
  const [formMainService, setFormMainService] = useState('Corte & Finalização');
  const [formServicePrice, setFormServicePrice] = useState('220');
  const [formServiceDuration, setFormServiceDuration] = useState('1h 00m');
  const [formWorkHours, setFormWorkHours] = useState('Terça a Sábado · 10:00 – 19:00');
  const [formStatus, setFormStatus] = useState<ProfessionalStatus>('Disponível');
  const [formCommissionRate, setFormCommissionRate] = useState('45');
  const [formAvatar, setFormAvatar] = useState(PORTRAIT_PRESETS[3].url);
  const [formAvatarAdj, setFormAvatarAdj] = useState<ImageAdjustment>({
    position: 'center',
    fit: 'cover',
  });

  // ESC closes open modals inside ProfessionalsView
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteConfirmProf) {
          setDeleteConfirmProf(null);
        } else if (isRegisterModalOpen) {
          setIsRegisterModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteConfirmProf, isRegisterModalOpen]);

  const effectiveSearch = (searchQuery || globalSearch).trim().toLowerCase();

  const filteredProfessionals = useMemo(() => {
    return professionals.filter((prof) => {
      const matchesStatus = statusFilter === 'Todos' || prof.status === statusFilter;
      if (!matchesStatus) return false;
      if (!effectiveSearch) return true;

      return (
        prof.name.toLowerCase().includes(effectiveSearch) ||
        prof.role.toLowerCase().includes(effectiveSearch) ||
        prof.specialties.some((s) => s.toLowerCase().includes(effectiveSearch)) ||
        prof.services.some((s) => s.name.toLowerCase().includes(effectiveSearch))
      );
    });
  }, [professionals, statusFilter, effectiveSearch]);

  const selectedProfessional = useMemo(() => {
    return professionals.find((p) => p.id === selectedProfId) ?? filteredProfessionals[0] ?? null;
  }, [professionals, selectedProfId, filteredProfessionals]);

  const profMetricsMap = useMemo(() => {
    const map = new Map<string, { revenue: number; count: number }>();
    for (const prof of professionals) {
      const matchingApps = appointments.filter(
        (a) =>
          a.status !== 'Cancelado' &&
          ((a.professionalId && a.professionalId === prof.id) ||
            a.professional.toLowerCase() === prof.name.toLowerCase())
      );
      const revenue = matchingApps.reduce((sum, a) => sum + (a.price || 0), 0);
      map.set(prof.id, { revenue, count: matchingApps.length });
    }
    return map;
  }, [professionals, appointments]);

  const teamStats = useMemo(() => {
    const availableCount = professionals.filter((p) => p.status === 'Disponível').length;
    const totalRevenue = professionals.reduce(
      (acc, p) => acc + (profMetricsMap.get(p.id)?.revenue ?? 0),
      0
    );
    const totalCommission = professionals.reduce((acc, p) => {
      const rev = profMetricsMap.get(p.id)?.revenue ?? 0;
      return acc + Math.round((rev * p.commissionRate) / 100);
    }, 0);
    const avgRating =
      professionals.length > 0
        ? (professionals.reduce((acc, p) => acc + p.rating, 0) / professionals.length).toFixed(1)
        : '—';

    return {
      total: professionals.length,
      availableCount,
      totalRevenue,
      totalCommission,
      avgRating,
    };
  }, [professionals, profMetricsMap]);

  const rankedProfessionals = useMemo(() => {
    return [...professionals].sort(
      (a, b) =>
        (profMetricsMap.get(b.id)?.revenue ?? 0) - (profMetricsMap.get(a.id)?.revenue ?? 0)
    );
  }, [professionals, profMetricsMap]);

  const handleCreateProfessional = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingProf) return;
    if (!formName.trim()) {
      setRegisterError('Informe o nome completo do profissional.');
      return;
    }
    if (!formEmail.trim()) {
      setRegisterError('Informe o e-mail de acesso do profissional.');
      return;
    }
    if (!formPassword || formPassword.length < 6) {
      setRegisterError('A senha de acesso deve ter pelo menos 6 caracteres.');
      return;
    }

    setRegisterError(null);
    setIsSubmittingProf(true);

    try {
      const specialtiesArr = formSpecialties
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedCommission = Math.min(80, Math.max(10, Number(formCommissionRate) || 40));
      const parsedPrice = Math.max(50, Number(formServicePrice) || 200);

      const created: ProfessionalProfile & { password?: string } = {
        id: `p-${Date.now()}`,
        name: formName.trim(),
        role: formRole.trim() || 'Especialista de Beleza',
        avatar: formAvatar,
        avatarAdjustment: formAvatarAdj,
        bannerImage: SALON_HERO_IMAGE,
        portfolio: [],
        phone: formPhone.trim() || 'Não informado',
        email: formEmail.trim().toLowerCase(),
        status: formStatus,
        specialties: specialtiesArr.length > 0 ? specialtiesArr : [formRole.trim() || 'Especialista'],
        services: [
          {
            name: formMainService.trim() || 'Atendimento Signature',
            duration: formServiceDuration.trim() || '1h 00m',
            price: parsedPrice,
          },
        ],
        workHoursSummary: formWorkHours.trim() || 'Terça a Sábado · 10:00 – 19:00',
        schedule: [
          { day: 'Seg', hours: 'Folga', active: false },
          { day: 'Ter', hours: '10:00–19:00', active: true },
          { day: 'Qua', hours: '10:00–19:00', active: true },
          { day: 'Qui', hours: '10:00–19:00', active: true },
          { day: 'Sex', hours: '10:00–19:00', active: true },
          { day: 'Sáb', hours: '09:00–18:00', active: true },
          { day: 'Dom', hours: 'Folga', active: false },
        ],
        commissionRate: parsedCommission,
        monthlyRevenueDemo: 0,
        monthlyGoalDemo: 10000,
        appointmentsCount: 0,
        rating: 5.0,
        bio: 'Profissional especialista cadastrado na equipe do Salão da Lili.',
        password: formPassword,
      };

      const result = await onAddProfessional(created);
      if (result && typeof result === 'object' && result.ok === false) {
        setRegisterError(result.message || 'Erro ao cadastrar profissional.');
        return;
      }

      setSelectedProfId(created.id);
      setFormName('');
      setFormPhone('');
      setFormEmail('');
      setFormPassword('');
      setIsRegisterModalOpen(false);
      setPendingActionFeedback('Profissional cadastrado com sucesso!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setRegisterError(`Falha ao cadastrar: ${msg}`);
    } finally {
      setIsSubmittingProf(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirmProf) return;
    const deletedId = deleteConfirmProf.id;
    onDeleteProfessional(deletedId);
    if (selectedProfId === deletedId) {
      const remaining = professionals.filter((p) => p.id !== deletedId);
      setSelectedProfId(remaining[0]?.id ?? null);
    }
    setDeleteConfirmProf(null);
  };

  const getStatusStyle = (status: ProfessionalStatus) => {
    switch (status) {
      case 'Disponível':
        return 'text-emerald-400';
      case 'Em Atendimento':
        return 'text-[#e5c484]';
      case 'Pausa':
        return 'text-amber-300';
      case 'Folga':
        return 'text-zinc-500';
    }
  };

  return (
    <div className="space-y-6">
      {/* Solicitações Pendentes de Profissionais */}
      {pendingRequests.filter((r) => r.status === 'pending').length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#e5c484] flex items-center gap-2">
                <UserCheck className="w-4 h-4" />
                <span>
                  Solicitações Pendentes de Aprovação ({pendingRequests.filter((r) => r.status === 'pending').length})
                </span>
              </h3>
              <p className="text-xs text-zinc-300 mt-0.5">
                Novos cadastros profissionais aguardando validação da diretoria para acesso ao painel.
              </p>
            </div>
            {pendingActionFeedback && (
              <span className="text-xs text-emerald-300">{pendingActionFeedback}</span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingRequests
              .filter((r) => r.status === 'pending')
              .map((req) => {
                const commission = approvalCommissions[req.userId] ?? 45;
                return (
                  <div
                    key={req.userId}
                    className="p-4 rounded-xl bg-zinc-950/90 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{req.fullName}</p>
                      <p className="text-xs text-[#e5c484] truncate">{req.specialty}</p>
                      {req.email && <p className="text-[11px] text-zinc-400 truncate">{req.email}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <label className="text-[11px] text-zinc-400">
                        Comissão %:
                        <input
                          type="number"
                          min={10}
                          max={80}
                          value={commission}
                          onChange={(e) =>
                            setApprovalCommissions((prev) => ({
                              ...prev,
                              [req.userId]: Number(e.target.value) || 45,
                            }))
                          }
                          className="ml-1.5 w-14 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white"
                        />
                      </label>
                      {onApprovePendingProfessional && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await onApprovePendingProfessional(req.userId, commission);
                            setPendingActionFeedback(res.message);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs text-emerald-200 font-semibold cursor-pointer"
                        >
                          Aprovar
                        </button>
                      )}
                      {onRejectPendingProfessional && (
                        <button
                          type="button"
                          onClick={() => setRejectTarget(req)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-rose-500/20 border border-zinc-700 text-xs text-rose-300 cursor-pointer"
                        >
                          Recusar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Equipe Ativa</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-white tabular-nums">{teamStats.total}</p>
            <span className="text-[11px] text-[#b8a394]">{teamStats.availableCount} disponíveis agora</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Produção da Equipe</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-white tabular-nums">
              R$ {teamStats.totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[11px] text-zinc-500">Atendimentos ativos</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Comissões Calculadas</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-[#e5c484] tabular-nums">
              R$ {teamStats.totalCommission.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[11px] text-[#b8a394]">Base real</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Avaliação Média</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-[#dfd0c3] tabular-nums flex items-center gap-1.5">
              <Star className="w-5 h-5 fill-[#e5c484] text-[#e5c484]" />
              {teamStats.avgRating}
            </p>
            <span className="text-[11px] text-zinc-400">Satisfação</span>
          </div>
        </div>
      </div>

      {/* RANKING OFICIAL DA EQUIPE & PRODUTIVIDADE (TRANSFERIDO DO DASHBOARD) */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800/80">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#e5c484]" />
              <span>Ranking Oficial da Equipe & Produtividade</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Desempenho mensal, faturamento por profissional, comissões individuais e avaliações
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRankingSection((prev) => !prev)}
            className="text-xs text-[#e5c484] hover:underline cursor-pointer"
          >
            {showRankingSection ? 'Recolher Ranking' : 'Expandir Ranking'}
          </button>
        </div>

        {showRankingSection && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {rankedProfessionals.map((prof, idx) => {
              const profRev = profMetricsMap.get(prof.id)?.revenue ?? 0;
              const commissionVal = Math.round((profRev * prof.commissionRate) / 100);
              const isSelected = selectedProfessional?.id === prof.id;
              return (
                <div
                  key={prof.id}
                  onClick={() => setSelectedProfId(prof.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedProfId(prof.id);
                    }
                  }}
                  className={`p-4 rounded-xl border transition-all cursor-pointer relative ${
                    isSelected
                      ? 'border-[#e5c484] bg-[#e5c484]/[0.06] shadow-md shadow-amber-500/10'
                      : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <AvatarWithFallback
                        src={prof.avatar}
                        alt={prof.name}
                        adjustment={prof.avatarAdjustment}
                        sizeClass="w-12 h-12"
                      />
                      <span
                        className={`absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center font-mono ${
                          idx === 0
                            ? 'bg-amber-400 text-black shadow-sm'
                            : idx === 1
                            ? 'bg-zinc-300 text-black'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-semibold text-white truncate">{prof.name}</h4>
                      <p className="text-[10px] text-zinc-400 truncate">{prof.role}</p>
                      <div className="flex items-center gap-1 text-[11px] text-amber-300 mt-1">
                        <Star className="w-3 h-3 fill-amber-300" />
                        <span>{prof.rating.toFixed(1)}</span>
                        <span className="text-zinc-500">·</span>
                        <span className="text-zinc-400">{prof.status}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-zinc-500 block">Faturamento</span>
                      <strong className="text-[#e5c484] font-mono font-semibold">
                        R$ {profRev.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-zinc-500 block">Comissão ({prof.commissionRate}%)</span>
                      <strong className="text-emerald-400 font-mono font-semibold">
                        R$ {commissionVal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Search & Status Filter Toolbar */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por profissional, especialidade ou serviço..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#e5c484]/60 outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 overflow-x-auto">
            {STATUS_OPTIONS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  statusFilter === status
                    ? 'bg-[#e5c484] text-black font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsRegisterModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black font-semibold text-xs px-4 py-2.5 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Cadastrar Profissional</span>
        </button>
      </div>

      {/* Main Split: Cards Grid + Detailed Schedule & Commission Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Professional Cards (7 cols) */}
        <div className="xl:col-span-7 space-y-4">
          {filteredProfessionals.length === 0 ? (
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl py-14 px-6 text-center">
              <p className="text-sm text-zinc-300 font-medium">Nenhum profissional encontrado</p>
              <p className="text-xs text-zinc-500 mt-1">
                Altere o filtro de status, pesquise outro termo ou cadastre um novo profissional.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('Todos');
                }}
                className="mt-4 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-[#e5c484] text-xs font-medium transition-colors cursor-pointer"
              >
                Exibir toda a equipe
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredProfessionals.map((prof) => {
                const isSelected = selectedProfessional?.id === prof.id;
                const isPausedOrOff = prof.status === 'Pausa' || prof.status === 'Folga';
                const profMetrics = profMetricsMap.get(prof.id) ?? { revenue: 0, count: 0 };
                const estimatedCommission = Math.round(
                  (profMetrics.revenue * prof.commissionRate) / 100
                );
                const goalProgress = Math.min(
                  100,
                  Math.round((profMetrics.revenue / Math.max(1, prof.monthlyGoalDemo)) * 100)
                );

                return (
                  <div
                    key={prof.id}
                    onClick={() => setSelectedProfId(prof.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedProfId(prof.id);
                      }
                    }}
                    className={`bg-zinc-900/60 border rounded-2xl p-5 transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                      isSelected
                        ? 'border-[#e5c484]/60 bg-[#e5c484]/[0.04]'
                        : 'border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <AvatarWithFallback
                            src={prof.avatar}
                            alt={prof.name}
                            adjustment={prof.avatarAdjustment}
                            sizeClass="w-14 h-14"
                          />
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-white truncate">{prof.name}</h3>
                            <p className="text-xs text-[#dfd0c3] truncate mt-0.5">{prof.role}</p>
                            <div className="flex items-center gap-2 text-[11px] mt-1">
                              <span className={`font-semibold ${getStatusStyle(prof.status)}`}>
                                {prof.status}
                              </span>
                              <span aria-hidden="true" className="text-zinc-600">·</span>
                              <span className="text-[#e5c484] font-medium tabular-nums flex items-center gap-1">
                                <Star className="w-3 h-3 fill-[#e5c484]" /> {prof.rating.toFixed(1)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Specialties (clean typographic list) */}
                      <div className="mt-4 pt-3 border-t border-zinc-800/70">
                        <p className="text-[11px] text-zinc-500">Especialidades</p>
                        <p className="text-xs text-zinc-200 mt-1 leading-relaxed">
                          {prof.specialties.join(' · ')}
                        </p>
                      </div>

                      {/* Work Schedule Summary */}
                      <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
                        <Clock className="w-3.5 h-3.5 text-[#e5c484] shrink-0" />
                        <span className="truncate">{prof.workHoursSummary}</span>
                      </div>
                    </div>

                    {/* Demonstrative Commission Bar & Quick Controls */}
                    <div className="pt-3 border-t border-zinc-800/70 space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-400">
                            Comissão ({prof.commissionRate}%)
                          </span>
                          <span className="font-mono font-semibold text-[#e5c484] tabular-nums">
                            R$ {estimatedCommission.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>

                        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#b6914e] to-[#e5c484] rounded-full transition-all"
                            style={{ width: `${goalProgress}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                          <span>{profMetrics.count} atendimentos</span>
                          <span>Meta: {goalProgress}%</span>
                        </div>
                      </div>

                      {/* Quick Action Controls on Card */}
                      <div
                        className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/60"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          {isPausedOrOff ? (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(prof.id, 'Disponível')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Retomar</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(prof.id, 'Pausa')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Pause className="w-3 h-3" />
                              <span>Pausar</span>
                            </button>
                          )}

                          {prof.status !== 'Em Atendimento' && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(prof.id, 'Em Atendimento')}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[#dfd0c3] text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              Em atendimento
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setDeleteConfirmProf(prof)}
                          className="p-1.5 rounded-lg bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-zinc-400 hover:text-rose-300 transition-colors cursor-pointer"
                          title="Desativar profissional"
                          aria-label={`Excluir ${prof.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Professional Full Details, Controls, Services, Schedule & Commission Demo (5 cols) */}
        <div className="xl:col-span-5 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-6">
          {selectedProfessional ? (
            <>
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-zinc-800/80">
                <div className="flex items-start gap-4 min-w-0">
                  <AvatarWithFallback
                    src={selectedProfessional.avatar}
                    alt={selectedProfessional.name}
                    adjustment={selectedProfessional.avatarAdjustment}
                    sizeClass="w-16 h-16"
                    className="rounded-2xl"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-serif text-xl text-white truncate">{selectedProfessional.name}</h3>
                    <p className="text-xs text-[#dfd0c3] mt-0.5">{selectedProfessional.role}</p>
                    <p className="text-xs text-zinc-400 mt-2 leading-relaxed">{selectedProfessional.bio}</p>
                  </div>
                </div>
              </div>

              {onUpdateProfessional && (
                <div className="space-y-3">
                  <MediaUploadControl
                    label="Foto de perfil do profissional (ADM)"
                    helperText="Atualiza o perfil e os cartões da equipe."
                    currentSrc={selectedProfessional.avatar}
                    adjustment={selectedProfessional.avatarAdjustment}
                    storageBucket="avatars"
                    storageFolder="professionals"
                    previewAspect="square"
                    fallbackAlt={selectedProfessional.name}
                    onChangeMedia={({ src }) =>
                      onUpdateProfessional(selectedProfessional.id, { avatar: src })
                    }
                    onChangeAdjustment={(adj) =>
                      onUpdateProfessional(selectedProfessional.id, { avatarAdjustment: adj })
                    }
                    onRemoveMedia={() =>
                      onUpdateProfessional(selectedProfessional.id, {
                        avatar: PORTRAIT_PRESETS[3].url,
                        avatarAdjustment: { position: 'center', fit: 'cover' },
                      })
                    }
                  />
                  <MediaUploadControl
                    label="Capa do profissional (ADM)"
                    helperText="Banner exibido no topo do painel individual deste profissional."
                    currentSrc={selectedProfessional.bannerImage ?? SALON_HERO_IMAGE}
                    adjustment={selectedProfessional.bannerAdjustment}
                    storageBucket="avatars"
                    storageFolder="professional-banners"
                    previewAspect="banner"
                    fallbackAlt={`Capa de ${selectedProfessional.name}`}
                    onChangeMedia={({ src }) =>
                      onUpdateProfessional(selectedProfessional.id, { bannerImage: src })
                    }
                    onChangeAdjustment={(adj) =>
                      onUpdateProfessional(selectedProfessional.id, { bannerAdjustment: adj })
                    }
                    onRemoveMedia={() =>
                      onUpdateProfessional(selectedProfessional.id, {
                        bannerImage: SALON_HERO_IMAGE,
                        bannerAdjustment: { position: 'center', fit: 'cover' },
                      })
                    }
                  />
                </div>
              )}

              {/* Interactive Controls: Disponível / Em Atendimento / Pausar / Retomar / Excluir */}
              <div className="space-y-3 pb-4 border-b border-zinc-800/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-400">Controle de status do profissional</span>
                  <span className={`text-xs font-semibold ${getStatusStyle(selectedProfessional.status)}`}>
                    {selectedProfessional.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(selectedProfessional.id, 'Disponível')}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selectedProfessional.status === 'Disponível'
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-semibold'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    Disponível
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateStatus(selectedProfessional.id, 'Em Atendimento')}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selectedProfessional.status === 'Em Atendimento'
                        ? 'bg-[#e5c484] border-[#e5c484] text-black font-semibold'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    Em atendimento
                  </button>

                  {selectedProfessional.status === 'Pausa' || selectedProfessional.status === 'Folga' ? (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(selectedProfessional.id, 'Disponível')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Retomar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(selectedProfessional.id, 'Pausa')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 transition-colors cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pausar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteConfirmProf(selectedProfessional)}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-zinc-950 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/35 text-rose-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir cadastro</span>
                  </button>
                </div>
              </div>

              {/* Contacts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800/70">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#e5c484]" /> Contato
                  </span>
                  <p className="text-zinc-200 font-medium mt-1 tabular-nums">{selectedProfessional.phone}</p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800/70">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#e5c484]" /> E-mail Corporativo
                  </span>
                  <p className="text-zinc-200 font-medium mt-1 truncate">{selectedProfessional.email}</p>
                </div>
              </div>

              {/* Services List */}
              <div>
                <h4 className="text-xs font-semibold text-white flex items-center gap-1.5 mb-3">
                  <Scissors className="w-3.5 h-3.5 text-[#e5c484]" /> Serviços Executados
                </h4>
                <div className="space-y-2">
                  {selectedProfessional.services.map((srv, idx) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-950/60 border border-zinc-800/70 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-zinc-200 font-medium truncate">{srv.name}</p>
                        <p className="text-[11px] text-zinc-500 tabular-nums">Duração média: {srv.duration}</p>
                      </div>
                      <span className="font-mono font-semibold text-[#e5c484] tabular-nums shrink-0">
                        R$ {srv.price.toLocaleString('pt-BR')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Work Schedule */}
              <div>
                <h4 className="text-xs font-semibold text-white flex items-center gap-1.5 mb-3">
                  <CalendarDays className="w-3.5 h-3.5 text-[#e5c484]" /> Escala & Horários
                </h4>
                <div className="grid grid-cols-7 gap-1.5">
                  {selectedProfessional.schedule.map((slot) => (
                    <div
                      key={slot.day}
                      className={`p-2 rounded-xl border text-center ${
                        slot.active
                          ? 'bg-zinc-950/80 border-zinc-800 text-zinc-200'
                          : 'bg-zinc-950/30 border-zinc-900 text-zinc-600'
                      }`}
                    >
                      <p className="text-[11px] font-semibold">{slot.day}</p>
                      <p className="text-[9px] mt-1 tabular-nums leading-tight">
                        {slot.active ? slot.hours.replace('–', '\n') : 'Folga'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Commission Breakdown */}
              <div className="p-4 rounded-2xl bg-zinc-950/80 border border-[#e5c484]/25 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-[#e5c484] flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5" /> Resumo de Comissões
                  </h4>
                  <span className="text-[10px] text-zinc-500">Produção registrada</span>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                  <div>
                    <p className="text-[11px] text-zinc-500">Taxa</p>
                    <p className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {selectedProfessional.commissionRate}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Base Produzida</p>
                    <p className="font-mono font-semibold text-[#dfd0c3] tabular-nums mt-0.5">
                      R${' '}
                      {(profMetricsMap.get(selectedProfessional.id)?.revenue ?? 0).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500">Repasse</p>
                    <p className="font-mono font-semibold text-[#e5c484] tabular-nums mt-0.5">
                      R${' '}
                      {Math.round(
                        ((profMetricsMap.get(selectedProfessional.id)?.revenue ?? 0) *
                          selectedProfessional.commissionRate) /
                          100
                      ).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-zinc-500">
              Selecione um profissional para visualizar especialidades, escala e comissões.
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal (Local Demonstrative Record Only) */}
      {deleteConfirmProf && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteConfirmProf(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-lg text-white">Excluir cadastro da equipe?</h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Você está prestes a remover <strong className="text-zinc-200">{deleteConfirmProf.name}</strong> da lista de profissionais ativos.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setDeleteConfirmProf(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-black text-xs font-semibold transition-colors cursor-pointer"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visual Professional Registration Modal */}
      {isRegisterModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsRegisterModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setIsRegisterModalOpen(false)}
              className="absolute top-5 right-5 text-zinc-400 hover:text-white p-1.5 rounded-lg bg-zinc-800/60 cursor-pointer"
              aria-label="Fechar modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#e5c484]/15 border border-[#e5c484]/30 flex items-center justify-center text-[#e5c484]">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-lg text-white">Cadastro de Profissional</h3>
                <p className="text-xs text-zinc-400">Inclua um novo membro na equipe do Salão da Lili</p>
              </div>
            </div>

            <form onSubmit={handleCreateProfessional} className="space-y-5">
              {registerError && (
                <div className="p-3.5 rounded-2xl bg-rose-950/60 border border-rose-500/50 flex items-start gap-2.5 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{registerError}</p>
                </div>
              )}

              {/* Photo Upload + Quick Presets */}
              <div className="space-y-3">
                <MediaUploadControl
                  label="Foto do profissional"
                  helperText="Carregue do dispositivo ou escolha um modelo rápido."
                  currentSrc={formAvatar}
                  adjustment={formAvatarAdj}
                  storageBucket="avatars"
                  storageFolder="professionals"
                  previewAspect="square"
                  fallbackAlt={formName || 'Prévia'}
                  onChangeMedia={({ src }) => setFormAvatar(src)}
                  onChangeAdjustment={setFormAvatarAdj}
                  onRemoveMedia={() => setFormAvatar(PORTRAIT_PRESETS[3].url)}
                />
                <div className="flex items-center gap-2 flex-wrap px-1">
                  <span className="text-[11px] text-zinc-400">Modelos rápidos:</span>
                  {PORTRAIT_PRESETS.map((preset) => {
                    const active = formAvatar === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setFormAvatar(preset.url)}
                        className={`relative rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                          active ? 'border-[#e5c484] scale-105' : 'border-zinc-800 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 object-cover"
                        />
                        {active && (
                          <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#e5c484] text-black flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex: Valentina Borges"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Cargo / Título</label>
                  <input
                    type="text"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Telefone</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="(11) 99000-0000"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">E-mail</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="profissional@salaodalili.com.br"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Senha de Acesso *</label>
                  <input
                    type="password"
                    required
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Status Inicial</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as ProfessionalStatus)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  >
                    <option value="Disponível">Disponível</option>
                    <option value="Em Atendimento">Em Atendimento</option>
                    <option value="Pausa">Pausa</option>
                    <option value="Folga">Folga</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Comissão (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    value={formCommissionRate}
                    onChange={(e) => setFormCommissionRate(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Especialidades (separadas por vírgula)
                </label>
                <input
                  type="text"
                  value={formSpecialties}
                  onChange={(e) => setFormSpecialties(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Serviço Principal</label>
                  <input
                    type="text"
                    value={formMainService}
                    onChange={(e) => setFormMainService(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Valor (R$)</label>
                  <input
                    type="number"
                    min={30}
                    value={formServicePrice}
                    onChange={(e) => setFormServicePrice(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Duração Média</label>
                  <input
                    type="text"
                    value={formServiceDuration}
                    onChange={(e) => setFormServiceDuration(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Resumo da Escala / Horários</label>
                <input
                  type="text"
                  value={formWorkHours}
                  onChange={(e) => setFormWorkHours(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProf}
                  className="px-5 py-2.5 rounded-xl bg-[#e5c484] hover:brightness-110 disabled:opacity-50 text-black text-xs font-semibold transition-all cursor-pointer flex items-center gap-2"
                >
                  {isSubmittingProf ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Cadastrando...</span>
                    </>
                  ) : (
                    <span>Adicionar à Equipe</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={Boolean(rejectTarget)}
        title="Recusar solicitação profissional"
        message={
          rejectTarget
            ? `Confirma recusar a solicitação de "${rejectTarget.fullName}"?`
            : ''
        }
        confirmLabel="Confirmar Recusa"
        isDestructive
        onCancel={() => setRejectTarget(null)}
        onConfirm={async () => {
          if (rejectTarget && onRejectPendingProfessional) {
            const res = await onRejectPendingProfessional(rejectTarget.userId);
            setPendingActionFeedback(res.message);
          }
          setRejectTarget(null);
        }}
      />
    </div>
  );
};
