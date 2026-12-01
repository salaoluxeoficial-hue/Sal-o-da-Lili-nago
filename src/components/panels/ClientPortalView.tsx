import React, { useEffect, useState } from 'react';
import {
  User,
  Calendar,
  History,
  Scissors,
  MessageSquare,
  CheckCircle2,
  LogOut,
  AlertTriangle,
  CreditCard,
  ShoppingBag,
  Wallet,
  ChevronRight,
} from 'lucide-react';
import {
  AlternativePaymentConfig,
  Appointment,
  BookingWaitlistItem,
  ClientAdvancePaymentItem,
  ClientProfile,
  ClientRoute,
  CreditCardPaymentConfig,
  DirectChatMessage,
  DirectChatThread,
  PixSettings,
  ProfessionalProfile,
  ServiceCatalogItem,
  WhatsAppSettings,
} from '../../types/salon';
import {
  INITIAL_PIX_SETTINGS,
  INITIAL_WHATSAPP_SETTINGS,
  PORTRAIT_PRESETS,
  SALON_HERO_IMAGE,
} from '../../data/mockSalonData';
import { formatISODateBR, getTodayISODate } from '../../utils/bookingUtils';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { ImageWithFallback } from '../ImageWithFallback';
import { HumanChatPanel } from '../chat/HumanChatPanel';
import { ClientAgendaView } from '../booking/ClientAgendaView';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { PixBrandIcon } from '../icons/BrandIcons';
import { PixPaymentCard } from '../payment/PixPaymentCard';
import { BiometricSecuritySection } from '../security/BiometricSecuritySection';

export type ClientHistoryTab = 'servicos' | 'compras' | 'pagamentos';

interface ClientPortalViewProps {
  route: ClientRoute;
  client: ClientProfile;
  appointments: Appointment[];
  serviceCatalog: ServiceCatalogItem[];
  professionals: ProfessionalProfile[];
  chatThreads: DirectChatThread[];
  pixSettings?: PixSettings;
  creditCardConfig?: CreditCardPaymentConfig;
  alternativePaymentConfig?: AlternativePaymentConfig;
  whatsappSettings?: WhatsAppSettings;
  historyTab?: ClientHistoryTab;
  onChangeHistoryTab?: (tab: ClientHistoryTab) => void;
  preselectedServiceId?: string | null;
  onClearPreselectedService?: () => void;
  onSelectServiceToBook?: (serviceId: string) => void;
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
  onUpdateOwnProfile: (
    updated: Partial<ClientProfile>
  ) => Promise<{ ok: boolean; message?: string }> | void;
  onAddAdvancePayment: (
    advance: ClientAdvancePaymentItem
  ) => Promise<{ ok: boolean; message?: string }> | void;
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
  onNavigateClient: (route: ClientRoute) => void;
  onLogoutToPublic: () => void;
  sessionTimeoutMinutes?: number;
  onLockSessionNow?: () => void;
}

export const ClientPortalView: React.FC<ClientPortalViewProps> = ({
  route,
  client,
  appointments,
  serviceCatalog,
  professionals,
  chatThreads,
  pixSettings = INITIAL_PIX_SETTINGS,
  creditCardConfig,
  alternativePaymentConfig,
  whatsappSettings = INITIAL_WHATSAPP_SETTINGS,
  historyTab: controlledHistoryTab,
  onChangeHistoryTab,
  preselectedServiceId,
  onClearPreselectedService,
  onSelectServiceToBook,
  onCreateOwnAppointment,
  onRescheduleAppointment,
  onReassignAppointmentProfessional,
  onCancelAppointment,
  onJoinWaitlist,
  onUpdateOwnProfile,
  onAddAdvancePayment,
  onEnsureChatThread,
  onSendChatMessage,
  onMarkThreadRead,
  onNavigateClient,
  onLogoutToPublic,
  sessionTimeoutMinutes,
  onLockSessionNow,
}) => {
  const ownAppointments = appointments.filter(
    (a) =>
      (client.id && a.clientId && a.clientId === client.id) ||
      a.client.toLowerCase() === client.name.toLowerCase()
  );
  const activeServices = serviceCatalog.filter((item) => item.active !== false);

  // Per-client profile form state (synced whenever active client persisted data changes)
  const [nameInput, setNameInput] = useState(client.name);
  const [phoneInput, setPhoneInput] = useState(client.phone);
  const [channelInput, setChannelInput] = useState<ClientProfile['preferredChannel']>(
    client.preferredChannel
  );
  const [preferredProfInput, setPreferredProfInput] = useState(client.preferredProfessional);
  const [allergiesInput, setAllergiesInput] = useState(client.allergies ?? '');
  const [importantNotesInput, setImportantNotesInput] = useState(client.importantNotes ?? '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Advance payment form state (lives cleanly inside Histórico -> Pagamentos & Sinais)
  const [advancePurpose, setAdvancePurpose] = useState('');
  const [advanceAmount, setAdvanceAmount] = useState('150');
  const [advanceProf, setAdvanceProf] = useState(client.preferredProfessional);
  const [advanceAddedNotice, setAdvanceAddedNotice] = useState<string | null>(null);
  const [advanceError, setAdvanceError] = useState<string | null>(null);

  // History sub-tab state
  const [localHistoryTab, setLocalHistoryTab] = useState<ClientHistoryTab>('servicos');
  const activeHistoryTab = controlledHistoryTab ?? localHistoryTab;
  const setHistoryTab = (tab: ClientHistoryTab) => {
    setLocalHistoryTab(tab);
    onChangeHistoryTab?.(tab);
  };

  // Preserve chat draft text across open/close toggles during the session
  const [chatDraft, setChatDraft] = useState('');

  useEffect(() => {
    setNameInput(client.name);
    setPhoneInput(client.phone);
    setChannelInput(client.preferredChannel);
    setPreferredProfInput(client.preferredProfessional);
    setAllergiesInput(client.allergies ?? '');
    setImportantNotesInput(client.importantNotes ?? '');
    setAdvanceProf(client.preferredProfessional);
  }, [
    client.id,
    client.name,
    client.phone,
    client.preferredChannel,
    client.preferredProfessional,
    client.allergies,
    client.importantNotes,
  ]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProfile) return;

    const cleanName = nameInput.trim();
    if (cleanName.length < 2) {
      setSavedNotice(false);
      setProfileError('Informe seu nome completo para salvar o perfil.');
      return;
    }

    const matchedProf = professionals.find(
      (p) => p.name.toLowerCase() === preferredProfInput.trim().toLowerCase()
    );

    setSavedNotice(false);
    setProfileError(null);
    setIsSavingProfile(true);
    try {
      const res = await onUpdateOwnProfile({
        name: cleanName,
        phone: phoneInput.trim(),
        preferredChannel: channelInput,
        preferredProfessional: preferredProfInput.trim(),
        preferredProfessionalId: matchedProf?.id,
        allergies: allergiesInput.trim(),
        importantNotes: importantNotesInput.trim(),
      });

      if (!res || res.ok !== true) {
        setSavedNotice(false);
        setProfileError(res?.message || 'Não foi possível salvar suas alterações no servidor.');
        return;
      }

      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3200);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleCreateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvanceError(null);
    setAdvanceAddedNotice(null);
    const numericAmount = Math.max(20, parseFloat(advanceAmount) || 0);
    const matchingProf = professionals.find(
      (p) => p.name.toLowerCase() === advanceProf.toLowerCase()
    );
    const res = await onAddAdvancePayment({
      id: `adv-${Date.now()}`,
      clientId: client.id,
      professionalId: matchingProf?.id,
      date: formatISODateBR(getTodayISODate()),
      dateISO: getTodayISODate(),
      purpose: advancePurpose.trim() || 'Sinal antecipado para próximo atendimento',
      professional: advanceProf || 'Salão da Lili',
      amount: numericAmount,
      status: 'Pendente',
    });
    if (res && res.ok === false) {
      setAdvanceError(res.message || 'Não foi possível registrar a solicitação de adiantamento.');
      return;
    }
    setAdvancePurpose('');
    setAdvanceAddedNotice(
      res?.message ||
        'Solicitação registrada como Pendente. O crédito será liberado após conferência da recepção.'
    );
    window.setTimeout(() => setAdvanceAddedNotice(null), 4000);
  };

  const purchases = client.purchases ?? [];
  const payments = client.payments ?? [];
  const advancePayments = client.advancePayments ?? [];
  const totalPrepaidCredit = advancePayments
    .filter((a) => a.status === 'Disponível como crédito')
    .reduce((sum, a) => sum + a.amount, 0);

  return (
    <div className="space-y-6">
      {route === 'perfil' && (
        <div className="space-y-6">
          {/* PERSONALIZED BANNER + PROFILE PHOTO + 3 WORKING BANNER BUTTONS */}
          <section className="rounded-3xl overflow-hidden border border-[#e5c484]/25 bg-zinc-900/60">
            <div className="relative h-36 sm:h-48 w-full bg-zinc-950">
              <ImageWithFallback
                src={client.bannerImage ?? SALON_HERO_IMAGE}
                alt={`Capa personalizada de ${client.name}`}
                adjustment={client.bannerAdjustment}
                className="w-full h-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/45 to-black/30" />
              <div className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4">
                <button
                  type="button"
                  onClick={onLogoutToPublic}
                  className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl bg-black/75 hover:bg-black border border-[#e5c484]/35 text-xs text-[#e5c484] font-semibold backdrop-blur-md cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Encerrar sessão</span>
                </button>
              </div>
            </div>

            <div className="px-4 sm:px-8 pb-6 -mt-10 relative flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
                <div className="p-1 rounded-full bg-zinc-950 border border-[#e5c484]/50 w-fit shrink-0">
                  <AvatarWithFallback
                    src={client.avatar}
                    alt={client.name}
                    adjustment={client.avatarAdjustment}
                    sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                  />
                </div>
                <div className="min-w-0 pb-1">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#e5c484] font-semibold">
                    Perfil Exclusivo · {client.tier}
                  </p>
                  <h2 className="font-serif text-2xl sm:text-3xl text-white truncate">
                    {client.name}
                  </h2>
                  <p className="text-xs text-[#b8a394] truncate">
                    {[client.email, client.phone, `Canal: ${client.preferredChannel}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {/* 3 INTERACTIVE BANNER BUTTONS: Visitas -> Histórico Serviços | Créditos -> Histórico Pagamentos | Agenda -> Agendamentos */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setHistoryTab('servicos');
                    onNavigateClient('historico');
                  }}
                  className="text-left px-3 sm:px-4 py-2.5 rounded-xl bg-zinc-950/85 hover:bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c484] transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#b8a394] group-hover:text-[#e5c484]">
                      Visitas
                    </span>
                    <ChevronRight className="w-3 h-3 text-zinc-500 group-hover:text-[#e5c484] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="font-serif text-lg text-white tabular-nums mt-0.5">
                    {client.totalVisits}
                  </p>
                  <span className="text-[10px] text-zinc-500 hidden sm:inline">Ver histórico</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHistoryTab('pagamentos');
                    onNavigateClient('historico');
                  }}
                  className="text-left px-3 sm:px-4 py-2.5 rounded-xl bg-zinc-950/85 hover:bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c484] transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#b8a394] group-hover:text-[#e5c484]">
                      Créditos
                    </span>
                    <ChevronRight className="w-3 h-3 text-zinc-500 group-hover:text-[#e5c484] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="font-serif text-lg text-[#e5c484] tabular-nums mt-0.5">
                    R$ {totalPrepaidCredit}
                  </p>
                  <span className="text-[10px] text-zinc-500 hidden sm:inline">Sinais & saldo</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateClient('agendamentos')}
                  className="text-left px-3 sm:px-4 py-2.5 rounded-xl bg-zinc-950/85 hover:bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c484] transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#b8a394] group-hover:text-[#e5c484]">
                      Agenda
                    </span>
                    <ChevronRight className="w-3 h-3 text-zinc-500 group-hover:text-[#e5c484] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="font-serif text-lg text-white tabular-nums mt-0.5">
                    {ownAppointments.filter((a) => a.status !== 'Cancelado').length}
                  </p>
                  <span className="text-[10px] text-zinc-500 hidden sm:inline">Abrir agenda</span>
                </button>
              </div>
            </div>
          </section>

          {/* PROFILE-ONLY WORKSPACE: Photo upload + Preferences + Allergies + Preferred Professional */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-5">
              <MediaUploadControl
                label="Minha Foto de Perfil"
                helperText="Personalize a foto exibida no seu portal e no atendimento com profissionais."
                currentSrc={client.avatar}
                adjustment={client.avatarAdjustment}
                storageBucket="avatars"
                storageFolder={client.userId ? `${client.userId}/avatar` : 'clients'}
                previewAspect="square"
                fallbackAlt={client.name}
                onChangeMedia={({ src }) =>
                  onUpdateOwnProfile({
                    avatar: src,
                  })
                }
                onChangeAdjustment={(adj) =>
                  onUpdateOwnProfile({ avatarAdjustment: adj })
                }
                onRemoveMedia={() =>
                  onUpdateOwnProfile({
                    avatar: PORTRAIT_PRESETS[0].url,
                    avatarAdjustment: { position: 'center', fit: 'cover' },
                  })
                }
              />

              <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
                <h3 className="font-serif text-base text-white">Atalhos da Minha Conta</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateClient('agendamentos')}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-950/75 hover:bg-zinc-900 border border-zinc-800 hover:border-[#e5c484]/40 text-zinc-200 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#e5c484]" />
                      <span>Agendar horário no calendário</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryTab('pagamentos');
                      onNavigateClient('historico');
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-gradient-to-b from-zinc-900 to-zinc-950 hover:border-[#e5c484]/55 border border-zinc-800 text-zinc-200 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <PixBrandIcon className="w-4 h-4 text-[#e5c484]" />
                      <span>Pagar com Pix & Ver Adiantamentos</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-zinc-500" />
                  </button>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="pb-4 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg text-white flex items-center gap-2">
                    <User className="w-4 h-4 text-[#e5c484]" />
                    <span>Preferências, Alergias & Profissional</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Dados privados vinculados exclusivamente ao seu perfil.
                  </p>
                </div>
                {savedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                    <CheckCircle2 className="w-4 h-4" /> Alterações salvas
                  </span>
                )}
              </div>

              {profileError && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                  {profileError}
                </p>
              )}

              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#dfd0c3]">
                  Profissional de preferência
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {professionals.map((prof) => {
                    const isSelected = preferredProfInput === prof.name;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => setPreferredProfInput(prof.name)}
                        className={`text-left p-3 rounded-xl border flex items-center gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#e5c484]/12 border-[#e5c484]/60'
                            : 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        <AvatarWithFallback
                          src={prof.avatar}
                          alt={prof.name}
                          adjustment={prof.avatarAdjustment}
                          sizeClass="w-10 h-10"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{prof.name}</p>
                          <p className="text-[11px] text-[#b8a394] truncate">{prof.role}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Nome completo
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isSavingProfile}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Seu nome completo"
                    className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-amber-300 mb-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Alergias & Sensibilidades</span>
                  </label>
                  <textarea
                    rows={2}
                    disabled={isSavingProfile}
                    value={allergiesInput}
                    onChange={(e) => setAllergiesInput(e.target.value)}
                    placeholder="Informe alergias a cosméticos, fragrâncias, amônia ou sensibilidade..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none resize-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Observações importantes para sua visita
                  </label>
                  <textarea
                    rows={2}
                    disabled={isSavingProfile}
                    value={importantNotesInput}
                    onChange={(e) => setImportantNotesInput(e.target.value)}
                    placeholder="Preferências de temperatura, bebidas, cuidados especiais..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none resize-none disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    disabled={isSavingProfile}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Canal preferido
                  </label>
                  <select
                    disabled={isSavingProfile}
                    value={channelInput}
                    onChange={(e) =>
                      setChannelInput(e.target.value as ClientProfile['preferredChannel'])
                    }
                    className="w-full min-h-[42px] bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none disabled:opacity-60"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Telefone">Telefone</option>
                    <option value="E-mail">E-mail</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateClient('atendimento')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Abrir Chat com {preferredProfInput || 'a Recepção'}</span>
                </button>

                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isSavingProfile ? 'Salvando...' : 'Salvar Perfil & Preferências'}
                </button>
              </div>
            </form>
          </div>

          <BiometricSecuritySection
            portalName="Área do Cliente"
            userId={client.userId ?? client.profileId}
            userEmail={client.email}
            sessionTimeoutMinutes={sessionTimeoutMinutes}
            onLockSessionNow={onLockSessionNow}
          />
        </div>
      )}

      {route === 'agendamentos' && (
        <ClientAgendaView
          client={client}
          appointments={appointments}
          serviceCatalog={activeServices}
          professionals={professionals}
          pixSettings={pixSettings}
          whatsappSettings={whatsappSettings}
          preselectedServiceId={preselectedServiceId}
          onClearPreselectedService={onClearPreselectedService}
          onCreateOwnAppointment={onCreateOwnAppointment}
          onRescheduleAppointment={onRescheduleAppointment}
          onReassignAppointmentProfessional={onReassignAppointmentProfessional}
          onCancelAppointment={onCancelAppointment}
          onJoinWaitlist={onJoinWaitlist}
          onClose={() => onNavigateClient('perfil')}
        />
      )}

      {route === 'historico' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-800/80">
            <div>
              <h2 className="font-serif text-xl text-white flex items-center gap-2">
                <History className="w-5 h-5 text-[#e5c484]" />
                <span>Histórico & Financeiro · {client.name}</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Serviços realizados, compras de produtos, pagamentos e adiantamentos isolados para sua conta.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 self-start md:self-auto">
              {(
                [
                  { id: 'servicos', label: 'Serviços', icon: Scissors },
                  { id: 'compras', label: 'Compras', icon: ShoppingBag },
                  { id: 'pagamentos', label: 'Pagamentos & Adiantamentos', icon: CreditCard },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeHistoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#e5c484] text-black font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeHistoryTab === 'servicos' && (
            <div className="space-y-3">
              {client.history.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">
                  Nenhum serviço anterior registrado.
                </p>
              ) : (
                client.history.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{item.service}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {item.date} · Profissional: {item.professional}
                      </p>
                      {item.notes && (
                        <p className="text-[11px] text-[#b8a394] mt-1">{item.notes}</p>
                      )}
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#e5c484] tabular-nums shrink-0">
                      R$ {item.value.toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeHistoryTab === 'compras' && (
            <div className="space-y-3">
              {purchases.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">
                  Nenhuma compra de produtos Home Care registrada para {client.name}.
                </p>
              ) : (
                purchases.map((pur) => (
                  <div
                    key={pur.id}
                    className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{pur.product}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {pur.date} · Qtd: {pur.quantity} · {pur.status}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#e5c484] tabular-nums shrink-0">
                      R$ {(pur.unitPrice * pur.quantity).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeHistoryTab === 'pagamentos' && (
            <div className="space-y-6">
              {/* READ-ONLY OFFICIAL PIX QR CODE CARD */}
              <PixPaymentCard
                pixSettings={pixSettings}
                whatsappSettings={whatsappSettings}
                onOpenSupport={() => onNavigateClient('atendimento')}
              />

              {(creditCardConfig?.enabled ||
                alternativePaymentConfig?.cashEnabled ||
                alternativePaymentConfig?.debitEnabled) && (
                <div className="p-4 rounded-2xl bg-zinc-950/75 border border-zinc-800 space-y-2 text-xs">
                  <h4 className="font-semibold text-[#e5c484]">Outras Formas de Pagamento</h4>
                  {creditCardConfig?.enabled && creditCardConfig.externalUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-zinc-300">
                        {creditCardConfig.instructions || 'Cartão de Crédito via link seguro'}
                      </span>
                      <a
                        href={creditCardConfig.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#e5c484] text-black font-semibold"
                      >
                        Pagar com Cartão
                      </a>
                    </div>
                  )}
                  {(alternativePaymentConfig?.cashEnabled ||
                    alternativePaymentConfig?.debitEnabled) && (
                    <p className="text-zinc-400">
                      Presencialmente na recepção:{' '}
                      {[
                        alternativePaymentConfig.debitEnabled ? 'Cartão de Débito' : '',
                        alternativePaymentConfig.cashEnabled ? 'Dinheiro' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      {alternativePaymentConfig.instructions
                        ? ` — ${alternativePaymentConfig.instructions}`
                        : ''}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#b8a394]">
                      Pagamentos Concluídos
                    </h3>
                    {payments.length === 0 ? (
                      <p className="text-xs text-zinc-400 py-6 text-center bg-zinc-950/50 rounded-xl border border-zinc-800">
                        Nenhum pagamento registrado.
                      </p>
                    ) : (
                      payments.map((pay) => (
                        <div
                          key={pay.id}
                          className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-white">{pay.description}</p>
                            <p className="text-xs text-zinc-400 mt-0.5">
                              {pay.date} · {pay.method} ·{' '}
                              <span className="text-emerald-400">{pay.status}</span>
                            </p>
                          </div>
                          <span className="font-mono text-sm font-semibold text-[#e5c484] tabular-nums shrink-0">
                            R$ {pay.amount.toLocaleString('pt-BR')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-zinc-800">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#b8a394]">
                        Adiantamentos & Créditos Disponíveis
                      </h3>
                      <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                        R$ {totalPrepaidCredit.toLocaleString('pt-BR')}
                      </span>
                    </div>
                    {advancePayments.length === 0 ? (
                      <p className="text-xs text-zinc-400 py-4 text-center bg-zinc-950/50 rounded-xl border border-zinc-800">
                        Sem adiantamentos ativos.
                      </p>
                    ) : (
                      advancePayments.map((adv) => (
                        <div
                          key={adv.id}
                          className="p-4 rounded-xl bg-zinc-950/70 border border-[#e5c484]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-white">{adv.purpose}</p>
                            <p className="text-xs text-zinc-400 mt-0.5">
                              {adv.date} · {adv.professional} · {adv.status}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums shrink-0">
                            R$ {adv.amount.toLocaleString('pt-BR')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <form
                  onSubmit={handleCreateAdvance}
                  className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-zinc-950/80 border border-zinc-800 space-y-3.5 h-fit"
                >
                  <h3 className="font-serif text-base text-white flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-[#e5c484]" />
                    <span>Registrar Adiantamento / Sinal</span>
                  </h3>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Registre um sinal antecipado vinculado ao seu perfil e envie o comprovante via chat ou WhatsApp para conferência da recepção.
                  </p>

                  <input
                    type="text"
                    value={advancePurpose}
                    onChange={(e) => setAdvancePurpose(e.target.value)}
                    placeholder="Ex: Sinal para Mechas Signature"
                    className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Valor (R$)</label>
                      <input
                        type="number"
                        min="20"
                        step="10"
                        value={advanceAmount}
                        onChange={(e) => setAdvanceAmount(e.target.value)}
                        className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Profissional</label>
                      <select
                        value={advanceProf}
                        onChange={(e) => setAdvanceProf(e.target.value)}
                        className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                      >
                        {professionals.map((p) => (
                          <option key={p.id} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {advanceError && (
                    <p className="text-xs text-rose-300">{advanceError}</p>
                  )}

                  {advanceAddedNotice && (
                    <p className="text-xs text-emerald-400">{advanceAddedNotice}</p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[42px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/40 text-[#e5c484] text-xs font-semibold cursor-pointer"
                  >
                    Registrar Sinal Antecipado
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {route === 'servicos' && (
        <div className="space-y-5">
          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl text-white flex items-center gap-2">
                <Scissors className="w-5 h-5 text-[#e5c484]" />
                <span>Serviços Disponíveis para Reserva</span>
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Escolha um ritual para abrir sua Agenda Personalizada com o cálculo automático do sinal de 50%.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateClient('agendamentos')}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-zinc-950 border border-[#e5c484]/35 text-[#e5c484] text-xs font-semibold cursor-pointer self-start"
            >
              Abrir Calendário
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {activeServices.map((item) => {
              const depositPct = item.requiresDeposit ? (item.depositPercentage ?? 50) : 0;
              const depositVal = Math.round((item.price * depositPct) / 100);
              return (
                <article
                  key={item.id}
                  className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[16/10] bg-zinc-950">
                      <ImageWithFallback
                        src={item.image || SALON_HERO_IMAGE}
                        alt={item.name}
                        adjustment={item.imageAdjustment}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-base text-white">{item.name}</h3>
                        <span className="font-mono text-sm font-semibold text-[#e5c484] tabular-nums shrink-0">
                          R$ {item.price}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#b8a394]">
                        {item.durationMinutes} min ·{' '}
                        {depositPct > 0
                          ? `Sinal ${depositPct}%: R$ ${depositVal}`
                          : 'Sem sinal antecipado'}
                      </p>
                      <p className="text-xs text-zinc-400 leading-relaxed">{item.description}</p>
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectServiceToBook) {
                          onSelectServiceToBook(item.id);
                        } else {
                          onNavigateClient('agendamentos');
                        }
                      }}
                      className="w-full min-h-[42px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
                    >
                      Agendar este ritual
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {route === 'atendimento' && (
        <HumanChatPanel
          viewerRole="client"
          viewerClient={client}
          clients={[client]}
          professionals={professionals}
          threads={chatThreads}
          appointments={appointments}
          pixSettings={pixSettings}
          whatsappSettings={whatsappSettings}
          onEnsureThread={onEnsureChatThread}
          onSendMessage={onSendChatMessage}
          onMarkThreadRead={onMarkThreadRead}
          draftText={chatDraft}
          onDraftChange={setChatDraft}
          onClose={() => onNavigateClient('perfil')}
        />
      )}
    </div>
  );
};
