import React, { useState } from 'react';
import {
  AlertCircle,
  BookUser,
  Calendar,
  Check,
  Loader2,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Appointment,
  ChatCalendarAttachment,
  ChatContactAttachment,
  ChatLocationAttachment,
  ProfessionalProfile,
} from '../../types/salon';

export type ActiveShareModalType = 'location' | 'contact' | 'calendar' | null;

export interface ChatShareModalsProps {
  activeModal: ActiveShareModalType;
  onClose: () => void;
  professionals?: ProfessionalProfile[];
  appointments?: Appointment[];
  onShareLocation: (location: ChatLocationAttachment) => void;
  onShareContact: (contact: ChatContactAttachment) => void;
  onShareCalendarEvent: (event: ChatCalendarAttachment) => void;
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: Array<'name' | 'tel' | 'email'>,
      options?: { multiple?: boolean }
    ) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
  };
}

export const ChatShareModals: React.FC<ChatShareModalsProps> = ({
  activeModal,
  onClose,
  professionals = [],
  appointments = [],
  onShareLocation,
  onShareContact,
  onShareCalendarEvent,
}) => {
  // Location state
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [locPreview, setLocPreview] = useState<ChatLocationAttachment | null>(null);
  const [locLabel, setLocLabel] = useState('Localização atual para atendimento');

  // Contact state
  const [contactAuthorized, setContactAuthorized] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactLoading, setContactLoading] = useState(false);

  // Calendar event state
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventTime, setEventTime] = useState('14:00');
  const [eventProfessional, setEventProfessional] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [eventError, setEventError] = useState<string | null>(null);

  if (!activeModal) return null;

  const supportsGeolocation =
    typeof navigator !== 'undefined' && typeof navigator.geolocation?.getCurrentPosition === 'function';
  const navWithContacts =
    typeof navigator !== 'undefined' ? (navigator as NavigatorWithContacts) : undefined;
  const supportsContactPicker = Boolean(navWithContacts?.contacts?.select);

  const handleRequestGeolocation = () => {
    setLocError(null);
    if (!supportsGeolocation) {
      setLocError('Geolocalização não é suportada neste navegador ou dispositivo.');
      return;
    }

    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracy = Math.round(position.coords.accuracy);
        setLocPreview({
          lat,
          lng,
          accuracy,
          label: locLabel.trim() || 'Localização compartilhada',
          mapUrl: `https://maps.google.com/?q=${lat},${lng}`,
        });
        setLocLoading(false);
      },
      (error) => {
        setLocLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocError(
            'Permissão de localização negada. Ative o acesso à localização no navegador para compartilhar.'
          );
        } else if (error.code === error.TIMEOUT) {
          setLocError('Tempo esgotado ao obter sua localização. Tente novamente.');
        } else {
          setLocError('Não foi possível obter a localização atual no momento.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleConfirmLocation = () => {
    if (!locPreview) return;
    onShareLocation({
      ...locPreview,
      label: locLabel.trim() || locPreview.label || 'Localização compartilhada',
    });
    setLocPreview(null);
    setLocError(null);
    onClose();
  };

  const handlePickDeviceContact = async () => {
    setContactError(null);
    if (!navWithContacts?.contacts?.select) {
      setContactAuthorized(true);
      return;
    }
    setContactLoading(true);
    try {
      const picked = await navWithContacts.contacts.select(['name', 'tel', 'email'], {
        multiple: false,
      });
      setContactLoading(false);
      setContactAuthorized(true);
      const first = picked?.[0];
      if (!first) return;
      setContactName(first.name?.[0] ?? '');
      setContactPhone(first.tel?.[0] ?? '');
      setContactEmail(first.email?.[0] ?? '');
      setContactRole('Agenda do dispositivo');
    } catch {
      setContactLoading(false);
      setContactError(
        'Não foi possível acessar a agenda do dispositivo ou a autorização foi cancelada.'
      );
    }
  };

  const handleConfirmContact = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (!contactAuthorized) {
      setContactError('Confirme a autorização para compartilhar os dados do contato.');
      return;
    }
    if (!contactName.trim()) {
      setContactError('Informe o nome do contato para compartilhar.');
      return;
    }
    onShareContact({
      name: contactName.trim(),
      phone: contactPhone.trim() || undefined,
      email: contactEmail.trim() || undefined,
      role: contactRole.trim() || undefined,
    });
    setContactName('');
    setContactPhone('');
    setContactEmail('');
    setContactRole('');
    setContactAuthorized(false);
    onClose();
  };

  const handleSelectAppointment = (appt: Appointment) => {
    onShareCalendarEvent({
      title: appt.service,
      date: appt.date || appt.dateISO || 'Data a confirmar',
      time: appt.time,
      professional: appt.professional,
      notes: `Status: ${appt.status}`,
    });
    onClose();
  };

  const handleSubmitCalendarEvent = (e: React.FormEvent) => {
    e.preventDefault();
    setEventError(null);
    if (!eventTitle.trim() || !eventDate.trim()) {
      setEventError('Informe pelo menos o título e a data do evento.');
      return;
    }
    const [yyyy, mm, dd] = eventDate.split('-');
    const formattedDate =
      yyyy && mm && dd && yyyy.length === 4 ? `${dd}/${mm}/${yyyy}` : eventDate;
    onShareCalendarEvent({
      title: eventTitle.trim(),
      date: formattedDate,
      time: eventTime.trim() || 'A combinar',
      professional: eventProfessional.trim() || undefined,
      notes: eventNotes.trim() || undefined,
    });
    setEventTitle('');
    setEventNotes('');
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto relative space-y-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {activeModal === 'location' && (
          <div className="space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-[#e5c484] flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span>Compartilhar Localização</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Mediante sua autorização explícita, solicitaremos ao navegador sua localização atual
                para enviar no chat.
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-zinc-900/80 border border-[#e5c484]/25 flex items-start gap-2.5 text-[11px] text-[#dfd0c3]">
              <ShieldCheck className="w-4 h-4 text-[#e5c484] shrink-0 mt-0.5" />
              <span>
                Sua posição só é consultada e enviada após você clicar em autorizar e confirmar o
                envio.
              </span>
            </div>

            {!supportsGeolocation && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-2 text-xs text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Este navegador ou ambiente não oferece suporte à API de geolocalização.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-zinc-300">
                Descrição do ponto (opcional)
              </label>
              <input
                type="text"
                value={locLabel}
                onChange={(e) => setLocLabel(e.target.value)}
                placeholder="Ex.: Chegando ao salão, ponto de referência..."
                className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />
            </div>

            {locError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{locError}</span>
              </div>
            )}

            {locPreview && (
              <div className="p-3.5 rounded-2xl bg-[#e5c484]/10 border border-[#e5c484]/40 space-y-1.5">
                <p className="text-xs font-semibold text-[#e5c484] flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>Localização obtida com sucesso</span>
                </p>
                <p className="text-[11px] text-zinc-200 font-mono">
                  Lat {locPreview.lat} · Lng {locPreview.lng}
                </p>
                {typeof locPreview.accuracy === 'number' && (
                  <p className="text-[10px] text-[#b8a394]">
                    Precisão aproximada: {locPreview.accuracy} m
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleRequestGeolocation}
                disabled={locLoading || !supportsGeolocation}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/45 text-xs font-semibold text-[#e5c484] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {locLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <MapPin className="w-4 h-4" />
                )}
                <span>{locPreview ? 'Atualizar posição' : 'Autorizar e obter posição'}</span>
              </button>

              {locPreview && (
                <button
                  type="button"
                  onClick={handleConfirmLocation}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer hover:brightness-110"
                >
                  Enviar Localização
                </button>
              )}
            </div>
          </div>
        )}

        {activeModal === 'contact' && (
          <form onSubmit={handleConfirmContact} className="space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-[#e5c484] flex items-center gap-2">
                <BookUser className="w-4 h-4" />
                <span>Compartilhar Contato</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Selecione um contato autorizado ou autorize o acesso à agenda do dispositivo.
              </p>
            </div>

            {supportsContactPicker ? (
              <button
                type="button"
                onClick={handlePickDeviceContact}
                disabled={contactLoading}
                className="w-full min-h-[40px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/40 text-xs font-semibold text-[#e5c484] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {contactLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BookUser className="w-4 h-4" />
                )}
                <span>Autorizar agenda do dispositivo</span>
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 text-[11px] text-[#b8a394]">
                A agenda nativa do aparelho (Contact Picker API) não é suportada neste navegador.
                Escolha um contato autorizado abaixo ou informe os dados com sua confirmação.
              </div>
            )}

            {professionals.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#b8a394]">
                  Contatos autorizados do salão
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                  {professionals.map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => {
                        setContactName(prof.name);
                        setContactRole(prof.role);
                        setContactAuthorized(true);
                        setContactError(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl bg-zinc-900/75 hover:bg-[#e5c484]/12 border border-zinc-800 hover:border-[#e5c484]/40 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="font-medium text-zinc-100 truncate">{prof.name}</span>
                      <span className="text-[10px] text-[#b8a394] truncate">{prof.role}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nome do contato *"
                className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Telefone / WhatsApp"
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="E-mail (opcional)"
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 cursor-pointer text-[11px] text-zinc-300">
              <input
                type="checkbox"
                checked={contactAuthorized}
                onChange={(e) => setContactAuthorized(e.target.checked)}
                className="mt-0.5 accent-[#e5c484]"
              />
              <span>
                Autorizo o compartilhamento deste contato na conversa atual.
              </span>
            </label>

            {contactError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{contactError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer hover:brightness-110"
            >
              Compartilhar Contato
            </button>
          </form>
        )}

        {activeModal === 'calendar' && (
          <div className="space-y-4">
            <div className="pr-8">
              <h3 className="font-serif text-lg text-[#e5c484] flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>Compartilhar Evento do Calendário</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Envie um agendamento confirmado ou crie um lembrete de horário para o chat.
              </p>
            </div>

            {appointments.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#b8a394]">
                  Agendamentos recentes disponíveis
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {appointments.slice(0, 6).map((appt) => (
                    <button
                      key={appt.id}
                      type="button"
                      onClick={() => handleSelectAppointment(appt)}
                      className="w-full text-left p-2.5 rounded-xl bg-zinc-900/80 hover:bg-[#e5c484]/12 border border-zinc-800 hover:border-[#e5c484]/45 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {appt.service}
                        </p>
                        <p className="text-[10px] text-[#b8a394] truncate">
                          {appt.date || appt.dateISO} às {appt.time} · {appt.professional}
                        </p>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-lg bg-[#e5c484]/15 text-[#e5c484] shrink-0">
                        Enviar
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmitCalendarEvent} className="space-y-2.5 pt-1 border-t border-zinc-800/80">
              <p className="text-[11px] font-medium text-zinc-300">
                Ou montar evento para compartilhar
              </p>
              <input
                type="text"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Título do evento (ex.: Retoque de Luzes) *"
                className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
                <input
                  type="time"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
                />
              </div>
              <input
                type="text"
                value={eventProfessional}
                onChange={(e) => setEventProfessional(e.target.value)}
                placeholder="Profissional ou local (opcional)"
                className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />
              <input
                type="text"
                value={eventNotes}
                onChange={(e) => setEventNotes(e.target.value)}
                placeholder="Observação rápida (opcional)"
                className="w-full h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none"
              />

              {eventError && (
                <p className="text-xs text-rose-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{eventError}</span>
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer hover:brightness-110"
              >
                Compartilhar Evento
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
