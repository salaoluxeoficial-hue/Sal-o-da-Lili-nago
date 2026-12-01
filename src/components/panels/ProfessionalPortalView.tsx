import React, { useState } from 'react';
import {
  Scissors,
  Calendar,
  Clock,
  Pause,
  Play,
  CheckCircle2,
  DollarSign,
  History,
  UserCheck,
  MessageSquare,
  Images,
  Plus,
  Trash2,
  Check,
} from 'lucide-react';
import {
  Appointment,
  ClientProfile,
  DirectChatMessage,
  DirectChatThread,
  ImageAdjustment,
  PaymentRecord,
  PortfolioMediaItem,
  ProfessionalProfile,
  ProfessionalRoute,
  ProfessionalStatus,
} from '../../types/salon';
import { PORTRAIT_PRESETS, SALON_HERO_IMAGE } from '../../data/mockSalonData';
import { formatISODateBR, getTodayISODate } from '../../utils/bookingUtils';
import { computeProfessionalCommissionsFromPayments } from '../../utils/financialAnalytics';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { ImageWithFallback } from '../ImageWithFallback';
import { HumanChatPanel } from '../chat/HumanChatPanel';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { BiometricSecuritySection } from '../security/BiometricSecuritySection';

interface ProfessionalPortalViewProps {
  route: ProfessionalRoute;
  professional: ProfessionalProfile;
  clients: ClientProfile[];
  appointments: Appointment[];
  paymentRecords?: PaymentRecord[];
  chatThreads: DirectChatThread[];
  onUpdateOwnStatus: (status: ProfessionalStatus) => void;
  onUpdateOwnProfile: (patch: Partial<ProfessionalProfile>) => void;
  onUpdateAppointmentStatus: (appointmentId: string, status: Appointment['status']) => void;
  onEnsureChatThread?: (target: {
    clientId: string;
    clientProfileId?: string;
    professionalId: string;
    professionalProfileId?: string;
    subject?: string;
  }) => Promise<string | null>;
  onSendChatMessage: (
    target: {
      threadId?: string;
      clientId: string;
      clientProfileId?: string;
      professionalId: string;
      professionalProfileId?: string;
      subject?: string;
    },
    message: DirectChatMessage
  ) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string } | void;
  onMarkThreadRead: (threadId: string, readerRole: 'client' | 'professional') => Promise<void> | void;
  onNavigateProfessional: (route: ProfessionalRoute) => void;
  sessionTimeoutMinutes?: number;
  onLockSessionNow?: () => void;
}

export const ProfessionalPortalView: React.FC<ProfessionalPortalViewProps> = ({
  route,
  professional,
  clients,
  appointments,
  paymentRecords = [],
  chatThreads,
  onUpdateOwnStatus,
  onUpdateOwnProfile,
  onUpdateAppointmentStatus,
  onEnsureChatThread,
  onSendChatMessage,
  onMarkThreadRead,
  onNavigateProfessional,
  sessionTimeoutMinutes,
  onLockSessionNow,
}) => {
  const [newWorkTitle, setNewWorkTitle] = useState('');
  const [newWorkCategory, setNewWorkCategory] = useState('Cabelo & Cor');
  const [newWorkSrc, setNewWorkSrc] = useState('');
  const [newWorkAdj, setNewWorkAdj] = useState<ImageAdjustment>({
    position: 'center',
    fit: 'cover',
  });
  const [portfolioDeleteId, setPortfolioDeleteId] = useState<string | null>(null);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');

  const ownAppointments = appointments.filter(
    (a) =>
      (professional.id && a.professionalId && a.professionalId === professional.id) ||
      a.professional.toLowerCase() === professional.name.toLowerCase()
  );
  const authorizedHistory = ownAppointments.filter((a) => a.status === 'Concluído');
  const profOwnerId = professional.profileId ?? professional.userId;
  const authorizedThreads = chatThreads.filter(
    (t) =>
      t.professionalId === professional.id ||
      (profOwnerId &&
        (t.professionalId === profOwnerId ||
          t.professionalProfileId === profOwnerId ||
          t.participants?.some((p) => p.profileId === profOwnerId)))
  );
  const unreadMessages = authorizedThreads.reduce(
    (sum, t) => sum + (t.unreadForProfessional ?? 0),
    0
  );

  const authorizedClientIds = new Set<string>([
    ...authorizedThreads.map((t) => t.clientId).filter(Boolean),
    ...authorizedThreads.map((t) => t.clientProfileId).filter((v): v is string => Boolean(v)),
    ...clients
      .filter((c) =>
        ownAppointments.some(
          (a) =>
            (a.clientId && a.clientId === c.id) ||
            a.client.toLowerCase() === c.name.toLowerCase()
        )
      )
      .map((c) => c.id),
  ]);
  const authorizedClients = clients.filter(
    (c) =>
      authorizedClientIds.has(c.id) ||
      (c.userId ? authorizedClientIds.has(c.userId) : false) ||
      (c.profileId ? authorizedClientIds.has(c.profileId) : false)
  );

  const commissionSummary = computeProfessionalCommissionsFromPayments(
    [professional],
    paymentRecords,
    appointments
  )[0];
  const confirmedProduction = commissionSummary?.confirmedRevenue ?? 0;
  const scheduledProduction = commissionSummary?.scheduledForecastRevenue ?? 0;
  const confirmedCommission = commissionSummary?.commissionPayable ?? 0;
  const goalProgress = Math.min(
    100,
    Math.round((confirmedProduction / Math.max(1, professional.monthlyGoalDemo || 10000)) * 100)
  );

  const portfolio = professional.portfolio ?? [];

  const handleAddPortfolioItem = (e: React.FormEvent) => {
    e.preventDefault();
    setPortfolioError(null);
    if (!newWorkSrc) {
      setPortfolioError('Selecione uma foto do trabalho antes de adicionar ao portfólio.');
      return;
    }

    const item: PortfolioMediaItem = {
      id: `pf-${Date.now()}`,
      title: newWorkTitle.trim() || 'Produção autoral',
      category: newWorkCategory,
      src: newWorkSrc,
      adjustment: newWorkAdj,
      createdAt: formatISODateBR(getTodayISODate()),
    };

    onUpdateOwnProfile({
      portfolio: [item, ...portfolio],
    });
    setNewWorkTitle('');
    setNewWorkSrc('');
    setNewWorkAdj({ position: 'center', fit: 'cover' });
  };

  const handleDeletePortfolioItem = (id: string) => {
    onUpdateOwnProfile({
      portfolio: portfolio.filter((item) => item.id !== id),
    });
    setPortfolioDeleteId(null);
  };

  return (
    <div className="space-y-6">
      {route === 'perfil' && (
        <div className="space-y-6">
          {/* PROFESSIONAL COVER BANNER + AVATAR */}
          <section className="rounded-3xl overflow-hidden border border-[#e5c484]/25 bg-zinc-900/60">
            <div className="relative h-36 sm:h-48 w-full bg-zinc-950">
              <ImageWithFallback
                src={professional.bannerImage ?? SALON_HERO_IMAGE}
                alt={`Capa de ${professional.name}`}
                adjustment={professional.bannerAdjustment}
                className="w-full h-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/45 to-black/30" />
            </div>

            <div className="px-4 sm:px-8 pb-6 -mt-10 relative flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
                <div className="p-1 rounded-full bg-zinc-950 border border-[#e5c484]/50 w-fit shrink-0">
                  <AvatarWithFallback
                    src={professional.avatar}
                    alt={professional.name}
                    adjustment={professional.avatarAdjustment}
                    sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                  />
                </div>
                <div className="min-w-0 pb-1">
                  <p className="text-[11px] uppercase tracking-wider text-[#e5c484] font-semibold">
                    Perfil Profissional · {professional.status}
                  </p>
                  <h2 className="font-serif text-2xl sm:text-3xl text-white truncate">
                    {professional.name}
                  </h2>
                  <p className="text-xs text-[#b8a394] truncate">{professional.role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateProfessional('chat')}
                className="min-h-[42px] px-4 py-2.5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer self-start md:self-auto"
              >
                <MessageSquare className="w-4 h-4" />
                <span>
                  Chat Autorizado{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
                </span>
              </button>
            </div>
          </section>

          {/* PROFILE PHOTO & COVER BANNER UPLOADS + BIO */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 space-y-4">
              <MediaUploadControl
                label="Foto de perfil do profissional"
                helperText="Atualiza seu retrato exibido para clientes e na escala da equipe."
                currentSrc={professional.avatar}
                adjustment={professional.avatarAdjustment}
                storageBucket="avatars"
                storageFolder={professional.userId ? `${professional.userId}/avatar` : 'professionals'}
                previewAspect="square"
                fallbackAlt={professional.name}
                onChangeMedia={({ src }) => onUpdateOwnProfile({ avatar: src })}
                onChangeAdjustment={(adj) => onUpdateOwnProfile({ avatarAdjustment: adj })}
                onRemoveMedia={() =>
                  onUpdateOwnProfile({
                    avatar: PORTRAIT_PRESETS[3].url,
                    avatarAdjustment: { position: 'center', fit: 'cover' },
                  })
                }
              />

              <MediaUploadControl
                label="Capa profissional"
                helperText="Banner horizontal exibido no topo do seu perfil profissional."
                currentSrc={professional.bannerImage ?? SALON_HERO_IMAGE}
                adjustment={professional.bannerAdjustment}
                storageBucket="avatars"
                storageFolder={professional.userId ? `${professional.userId}/banner` : 'professional-banners'}
                previewAspect="banner"
                fallbackAlt={`Capa de ${professional.name}`}
                onChangeMedia={({ src }) => onUpdateOwnProfile({ bannerImage: src })}
                onChangeAdjustment={(adj) => onUpdateOwnProfile({ bannerAdjustment: adj })}
                onRemoveMedia={() =>
                  onUpdateOwnProfile({
                    bannerImage: SALON_HERO_IMAGE,
                    bannerAdjustment: { position: 'center', fit: 'cover' },
                  })
                }
              />
            </div>

            <div className="lg:col-span-6 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
              <p className="text-xs text-zinc-300 leading-relaxed">{professional.bio}</p>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
                  <span className="text-[11px] text-[#b8a394]">Meus atendimentos</span>
                  <p className="font-serif text-lg text-white mt-0.5 tabular-nums">
                    {ownAppointments.length}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
                  <span className="text-[11px] text-[#b8a394]">Conversas autorizadas</span>
                  <p className="font-serif text-lg text-[#e5c484] mt-0.5 tabular-nums">
                    {authorizedThreads.length}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-800 space-y-2 text-xs">
                <p className="text-[11px] text-[#b8a394] uppercase tracking-wider">Especialidades</p>
                <p className="text-zinc-200">{professional.specialties.join(' · ')}</p>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-zinc-800">
                <h3 className="font-serif text-base text-white flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-[#e5c484]" />
                  <span>Serviços & Duração</span>
                </h3>
                {professional.services.map((srv, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-semibold text-white">{srv.name}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Duração estimada: {srv.duration}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#e5c484] tabular-nums">
                      R$ {srv.price}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* PORTFOLIO PROFISSIONAL SECTION */}
          <section className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800/80">
              <div>
                <h3 className="font-serif text-lg text-white flex items-center gap-2">
                  <Images className="w-4 h-4 text-[#e5c484]" />
                  <span>Portfólio Profissional</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Envie, ajuste, substitua ou remova registros dos seus trabalhos.
                </p>
              </div>
              <span className="text-xs text-[#b8a394] tabular-nums">
                {portfolio.length} {portfolio.length === 1 ? 'trabalho' : 'trabalhos'}
              </span>
            </div>

            <form
              onSubmit={handleAddPortfolioItem}
              className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
            >
              <div className="lg:col-span-7">
                <MediaUploadControl
                  label="Adicionar trabalho ao portfólio"
                  helperText="Selecione uma foto de resultado para incluir no seu portfólio."
                  currentSrc={newWorkSrc}
                  adjustment={newWorkAdj}
                  storageBucket="public-media"
                  storageFolder="portfolio"
                  previewAspect="card"
                  fallbackAlt="Prévia do trabalho"
                  onChangeMedia={({ src }) => {
                    setNewWorkSrc(src);
                    setPortfolioError(null);
                  }}
                  onChangeAdjustment={setNewWorkAdj}
                  onRemoveMedia={() => setNewWorkSrc('')}
                />
              </div>

              <div className="lg:col-span-5 p-4 rounded-2xl bg-zinc-950/75 border border-zinc-800 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Título do trabalho
                  </label>
                  <input
                    type="text"
                    value={newWorkTitle}
                    onChange={(e) => setNewWorkTitle(e.target.value)}
                    placeholder="Ex: Loiro Champagne & Gloss"
                    className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={newWorkCategory}
                    onChange={(e) => setNewWorkCategory(e.target.value)}
                    className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                  >
                    <option value="Cabelo & Cor">Cabelo & Cor</option>
                    <option value="Estética">Estética</option>
                    <option value="Unhas">Unhas</option>
                    <option value="Finalização">Finalização</option>
                  </select>
                </div>

                {portfolioError && <p className="text-xs text-rose-300">{portfolioError}</p>}

                <button
                  type="submit"
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publicar no Meu Portfólio</span>
                </button>
              </div>
            </form>

            {portfolio.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center bg-zinc-950/50 rounded-xl border border-zinc-800">
                Seu portfólio ainda não possui itens adicionados nesta sessão.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {portfolio.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-zinc-950/75 border border-zinc-800 overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-black overflow-hidden">
                        <ImageWithFallback
                          src={item.src}
                          alt={item.title}
                          adjustment={item.adjustment}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-[#b8a394]">
                          {item.category} · {item.createdAt}
                        </p>
                        <p className="text-xs font-semibold text-white mt-0.5">{item.title}</p>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-2">
                      {portfolioDeleteId === item.id ? (
                        <div className="flex items-center justify-between w-full gap-1.5 text-[11px]">
                          <span className="text-rose-200">Excluir item?</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeletePortfolioItem(item.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500 text-black font-semibold cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Sim
                            </button>
                            <button
                              type="button"
                              onClick={() => setPortfolioDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="text-[11px] text-zinc-500">Portfólio ativo</span>
                          <button
                            type="button"
                            onClick={() => setPortfolioDeleteId(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-rose-500/15 border border-zinc-800 text-xs text-zinc-300 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {route === 'agenda' && (
        <div className="space-y-6">
          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="pb-3 border-b border-zinc-800">
              <h2 className="font-serif text-xl text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#e5c484]" />
                <span>Escala Semanal · {professional.name}</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">{professional.workHoursSummary}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {professional.schedule.map((d) => (
                <div
                  key={d.day}
                  className={`p-3 rounded-xl border text-center ${
                    d.active
                      ? 'bg-zinc-950 border-[#e5c484]/30'
                      : 'bg-zinc-950/40 border-zinc-800/60 opacity-60'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#e5c484]">{d.day}</p>
                  <p className="text-[11px] text-zinc-300 mt-1">{d.hours}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="font-serif text-lg text-white">Compromissos na Minha Agenda</h3>
            {ownAppointments.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">
                Nenhum agendamento atribuído a você neste momento.
              </p>
            ) : (
              <div className="divide-y divide-zinc-800/70">
                {ownAppointments.map((app) => (
                  <div
                    key={app.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarWithFallback src={app.avatar} alt={app.client} sizeClass="w-10 h-10" />
                      <div>
                        <p className="text-xs font-semibold text-white">{app.client}</p>
                        <p className="text-[11px] text-zinc-400">{app.service}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-mono text-zinc-200 bg-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-800">
                        {app.date} · {app.time}
                      </span>
                      <span className="text-[#e5c484] font-semibold">{app.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <BiometricSecuritySection
            portalName="Painel Profissional"
            userId={professional.userId}
            userEmail={professional.email}
            sessionTimeoutMinutes={sessionTimeoutMinutes}
            onLockSessionNow={onLockSessionNow}
          />
        </div>
      )}

      {route === 'atendimentos' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="pb-4 border-b border-zinc-800">
            <h2 className="font-serif text-xl text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#e5c484]" />
              <span>Meus Atendimentos</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Atualize o andamento dos seus atendimentos (restrito à sua fila própria).
            </p>
          </div>

          {ownAppointments.length === 0 ? (
            <p className="text-xs text-zinc-400 py-8 text-center">Sem atendimentos atribuídos.</p>
          ) : (
            <div className="space-y-3">
              {ownAppointments.map((app) => (
                <div
                  key={app.id}
                  className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <AvatarWithFallback src={app.avatar} alt={app.client} sizeClass="w-11 h-11" />
                    <div>
                      <p className="text-sm font-semibold text-white">{app.client}</p>
                      <p className="text-xs text-zinc-400">
                        {app.service} · <span className="font-mono text-[#e5c484]">{app.date} · {app.time}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateAppointmentStatus(app.id, 'Em Andamento')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        app.status === 'Em Andamento'
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      Iniciar
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateAppointmentStatus(app.id, 'Concluído')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        app.status === 'Concluído'
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      Concluir
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {route === 'chat' && (
        <HumanChatPanel
          viewerRole="professional"
          viewerProfessional={professional}
          clients={authorizedClients}
          professionals={[professional]}
          threads={authorizedThreads}
          appointments={ownAppointments}
          onEnsureThread={onEnsureChatThread}
          onSendMessage={onSendChatMessage}
          onMarkThreadRead={onMarkThreadRead}
          draftText={chatDraft}
          onDraftChange={setChatDraft}
          onClose={() => onNavigateProfessional('perfil')}
        />
      )}

      {route === 'disponibilidade' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="pb-4 border-b border-zinc-800">
            <h2 className="font-serif text-xl text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#e5c484]" />
              <span>Controle Próprio de Disponibilidade</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Status atual: <strong className="text-[#e5c484]">{professional.status}</strong>. Alterações refletem na disponibilidade de agendamento.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => onUpdateOwnStatus('Disponível')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                professional.status === 'Disponível'
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-zinc-950/70 border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 mb-2" />
              <p className="text-xs font-semibold">Disponível</p>
              <p className="text-[11px] opacity-80 mt-0.5">Pronto para atender</p>
            </button>

            <button
              type="button"
              onClick={() => onUpdateOwnStatus('Em Atendimento')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                professional.status === 'Em Atendimento'
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                  : 'bg-zinc-950/70 border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Scissors className="w-5 h-5 mb-2" />
              <p className="text-xs font-semibold">Em Atendimento</p>
              <p className="text-[11px] opacity-80 mt-0.5">Com cliente em cabine</p>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateOwnStatus(professional.status === 'Pausa' ? 'Disponível' : 'Pausa')
              }
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                professional.status === 'Pausa'
                  ? 'bg-[#e5c484]/15 border-[#e5c484]/50 text-[#e5c484]'
                  : 'bg-zinc-950/70 border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              {professional.status === 'Pausa' ? (
                <Play className="w-5 h-5 mb-2" />
              ) : (
                <Pause className="w-5 h-5 mb-2" />
              )}
              <p className="text-xs font-semibold">
                {professional.status === 'Pausa' ? 'Retomar Expediente' : 'Pausar'}
              </p>
              <p className="text-[11px] opacity-80 mt-0.5">
                {professional.status === 'Pausa' ? 'Voltar para disponível' : 'Intervalo temporário'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onUpdateOwnStatus('Folga')}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                professional.status === 'Folga'
                  ? 'bg-zinc-800 border-zinc-600 text-white'
                  : 'bg-zinc-950/70 border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Clock className="w-5 h-5 mb-2" />
              <p className="text-xs font-semibold">Folga / Encerrado</p>
              <p className="text-[11px] opacity-80 mt-0.5">Fora da escala atual</p>
            </button>
          </div>
        </div>
      )}

      {route === 'historico' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="pb-4 border-b border-zinc-800">
            <h2 className="font-serif text-xl text-white flex items-center gap-2">
              <History className="w-5 h-5 text-[#e5c484]" />
              <span>Histórico Autorizado</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Apenas atendimentos concluídos sob sua responsabilidade (sem exposição da base completa de clientes).
            </p>
          </div>

          {authorizedHistory.length === 0 ? (
            <p className="text-xs text-zinc-400 py-8 text-center">
              Nenhum atendimento concluído registrado na fila atual para {professional.name}.
            </p>
          ) : (
            <div className="space-y-3">
              {authorizedHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{item.service}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {item.date} às {item.time} · Atendimento: {item.client}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    Concluído
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {route === 'comissoes' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="pb-4 border-b border-zinc-800">
            <h2 className="font-serif text-xl text-white flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-[#e5c484]" />
              <span>Minhas Comissões</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Indicadores individuais calculados sobre os atendimentos atribuídos a {professional.name}. O percentual de comissão é definido pela administração.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800">
              <span className="text-[11px] text-[#b8a394] uppercase tracking-wider">Receita Liquidada</span>
              <p className="font-serif text-2xl text-white mt-1 tabular-nums">
                R$ {confirmedProduction.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[11px] text-zinc-500 mt-1 block">
                Previsto em agenda: R$ {scheduledProduction.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800">
              <span className="text-[11px] text-[#b8a394] uppercase tracking-wider">
                Repasse Confirmado ({professional.commissionRate}%)
              </span>
              <p className="font-serif text-2xl text-[#e5c484] mt-1 tabular-nums">
                R$ {confirmedCommission.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[11px] text-zinc-500 mt-1 block">
                Calculado apenas sobre pagamentos confirmados
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800">
              <span className="text-[11px] text-[#b8a394] uppercase tracking-wider">Meta Individual</span>
              <p className="font-serif text-2xl text-white mt-1 tabular-nums">{goalProgress}%</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>
                Progresso em relação à meta (R$ {(professional.monthlyGoalDemo || 10000).toLocaleString('pt-BR')})
              </span>
              <span className="font-mono text-[#e5c484] tabular-nums">{goalProgress}%</span>
            </div>
            <div className="w-full h-2.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-[#c9a461] to-[#e5c484] rounded-full transition-all"
                style={{ width: `${goalProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
