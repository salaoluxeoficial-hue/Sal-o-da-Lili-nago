import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Phone,
  Mail,
  Calendar,
  Sparkles,
  Clock,
  X,
  Scissors,
  MessageSquare,
  ChevronRight,
  Gift,
  Check,
  FileText,
} from 'lucide-react';
import { ClientProfile, ClientTier, ImageAdjustment, ProfessionalProfile } from '../types/salon';
import { PORTRAIT_PRESETS } from '../data/mockSalonData';
import { formatISODateBR, getTodayISODate } from '../utils/bookingUtils';
import { AvatarWithFallback } from './AvatarWithFallback';
import { MediaUploadControl } from './media/MediaUploadControl';

interface ClientsViewProps {
  clients: ClientProfile[];
  professionals?: ProfessionalProfile[];
  onAddClient: (newClient: ClientProfile) => void;
  onUpdateClientTier: (clientId: string, tier: ClientTier) => void;
  onUpdateClient?: (clientId: string, patch: Partial<ClientProfile>) => void;
  onBookForClient: (clientName: string, preferredProfessional?: string) => void;
  globalSearch?: string;
}

const TIER_OPTIONS: Array<'Todos' | ClientTier> = ['Todos', 'VIP', 'Recorrente', 'Novo', 'Inativo'];

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  professionals = [],
  onAddClient,
  onUpdateClientTier,
  onUpdateClient,
  onBookForClient,
  globalSearch = '',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTier, setSelectedTier] = useState<'Todos' | ClientTier>('Todos');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(clients[0]?.id ?? null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formBirthday, setFormBirthday] = useState('');
  const [formTier, setFormTier] = useState<ClientTier>('Novo');
  const [formChannel, setFormChannel] = useState<'WhatsApp' | 'Telefone' | 'E-mail'>('WhatsApp');
  const [formProfessional, setFormProfessional] = useState(professionals[0]?.name ?? '');
  const [formFavoriteServices, setFormFavoriteServices] = useState('Corte Styling, Hidratação');
  const [formNotes, setFormNotes] = useState('');
  const [formAvatar, setFormAvatar] = useState(PORTRAIT_PRESETS[0].url);
  const [formAvatarAdj, setFormAvatarAdj] = useState<ImageAdjustment>({
    position: 'center',
    fit: 'cover',
  });

  useEffect(() => {
    if (!isRegisterModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsRegisterModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRegisterModalOpen]);

  const effectiveSearch = (searchQuery || globalSearch).trim().toLowerCase();

  const filteredClients = useMemo(() => {
    return clients.filter((client) => {
      const matchesTier = selectedTier === 'Todos' || client.tier === selectedTier;
      if (!matchesTier) return false;
      if (!effectiveSearch) return true;

      return (
        client.name.toLowerCase().includes(effectiveSearch) ||
        client.email.toLowerCase().includes(effectiveSearch) ||
        client.phone.toLowerCase().includes(effectiveSearch) ||
        client.preferredProfessional.toLowerCase().includes(effectiveSearch) ||
        client.favoriteServices.some((s) => s.toLowerCase().includes(effectiveSearch))
      );
    });
  }, [clients, selectedTier, effectiveSearch]);

  const selectedClient = useMemo(() => {
    return clients.find((c) => c.id === selectedClientId) ?? filteredClients[0] ?? null;
  }, [clients, selectedClientId, filteredClients]);

  const summaryMetrics = useMemo(() => {
    const total = clients.length;
    const vipCount = clients.filter((c) => c.tier === 'VIP').length;
    const newCount = clients.filter((c) => c.tier === 'Novo').length;
    const totalRevenue = clients.reduce((sum, c) => sum + c.totalSpent, 0);
    return { total, vipCount, newCount, totalRevenue };
  }, [clients]);

  const handleCreateClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const servicesList = formFavoriteServices
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const matchedProf = professionals.find(
      (p) => p.name.toLowerCase() === formProfessional.toLowerCase()
    );

    const created: ClientProfile = {
      id: `c-${Date.now()}`,
      name: formName.trim(),
      avatar: formAvatar,
      avatarAdjustment: formAvatarAdj,
      phone: formPhone.trim() || 'Não informado',
      email: formEmail.trim() || 'cliente@salaodalili.com.br',
      birthday: formBirthday.trim() || '—',
      tier: formTier,
      preferredChannel: formChannel,
      preferredProfessional: formProfessional || matchedProf?.name || 'Sem preferência',
      preferredProfessionalId: matchedProf?.id,
      favoriteServices: servicesList.length > 0 ? servicesList : ['Atendimento Personalizado'],
      lastVisit: formatISODateBR(getTodayISODate()),
      totalVisits: 1,
      totalSpent: 0,
      technicalNotes: formNotes.trim() || 'Cadastro realizado via painel administrativo.',
      history: [],
    };

    onAddClient(created);
    setSelectedClientId(created.id);
    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setFormBirthday('');
    setFormNotes('');
    setIsRegisterModalOpen(false);
  };

  const getTierTextStyle = (tier: ClientTier) => {
    switch (tier) {
      case 'VIP':
        return 'text-[#e5c484]';
      case 'Recorrente':
        return 'text-[#dfd0c3]';
      case 'Novo':
        return 'text-emerald-400';
      case 'Inativo':
        return 'text-zinc-500';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Clientes Cadastrados</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-white tabular-nums">{summaryMetrics.total}</p>
            <span className="text-[11px] text-[#b8a394]">Base ativa</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Membros VIP</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-[#e5c484] tabular-nums">{summaryMetrics.vipCount}</p>
            <span className="text-[11px] text-zinc-400">Atendimento prioritário</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Novos Cadastros</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-white tabular-nums">{summaryMetrics.newCount}</p>
            <span className="text-[11px] text-emerald-400">Primeiras visitas</span>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5">
          <span className="text-xs font-medium text-zinc-400">Volume Acumulado</span>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-serif text-2xl font-semibold text-[#dfd0c3] tabular-nums">
              R$ {summaryMetrics.totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[11px] text-zinc-500">Histórico consolidado</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por nome, telefone, e-mail ou serviço..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#e5c484]/60 outline-none transition-colors"
            />
          </div>

          {/* Interactive Filter Controls */}
          <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 overflow-x-auto">
            {TIER_OPTIONS.map((tier) => (
              <button
                key={tier}
                onClick={() => setSelectedTier(tier)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedTier === tier
                    ? 'bg-[#e5c484] text-black font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setIsRegisterModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black font-semibold text-xs px-4 py-2.5 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Cadastrar Cliente</span>
        </button>
      </div>

      {/* Main Split: Client Directory + Client Details & History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Client List (7 cols) */}
        <div className="xl:col-span-7 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Diretório de Clientes</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                {filteredClients.length} {filteredClients.length === 1 ? 'registro exibido' : 'registros exibidos'}
              </p>
            </div>
            <span className="text-[11px] text-[#b8a394]">Clique para ver histórico</span>
          </div>

          {filteredClients.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="text-sm text-zinc-300 font-medium">Nenhum cliente encontrado</p>
              <p className="text-xs text-zinc-500 mt-1">
                Ajuste os termos de pesquisa ou cadastre um novo perfil de cliente.
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTier('Todos');
                }}
                className="mt-4 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-[#e5c484] text-xs font-medium transition-colors cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/60">
              {filteredClients.map((client) => {
                const isSelected = selectedClient?.id === client.id;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => setSelectedClientId(client.id)}
                    className={`w-full text-left px-6 py-4 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#e5c484]/10'
                        : 'hover:bg-zinc-800/35'
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <AvatarWithFallback
                        src={client.avatar}
                        alt={client.name}
                        adjustment={client.avatarAdjustment}
                        sizeClass="w-12 h-12"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-semibold text-white truncate">{client.name}</h4>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className={`text-xs font-medium ${getTierTextStyle(client.tier)}`}>
                            {client.tier}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-zinc-400 mt-1 truncate">
                          <span className="tabular-nums">{client.phone}</span>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="truncate">{client.email}</span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-[#b8a394] mt-1 truncate">
                          <span>Pref: {client.preferredProfessional}</span>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="truncate">{client.favoriteServices.slice(0, 2).join(', ')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="hidden sm:block text-right">
                        <p className="text-xs font-mono font-semibold text-[#e5c484] tabular-nums">
                          R$ {client.totalSpent.toLocaleString('pt-BR')}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                          {client.totalVisits} visitas · Última {client.lastVisit}
                        </p>
                      </div>
                      <ChevronRight className={`w-4 h-4 transition-transform ${isSelected ? 'text-[#e5c484] translate-x-0.5' : 'text-zinc-600'}`} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Client Details & History (5 cols) */}
        <div className="xl:col-span-5 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-6">
          {selectedClient ? (
            <>
              {/* Profile Header */}
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-zinc-800/80">
                <div className="flex items-center gap-4 min-w-0">
                  <AvatarWithFallback
                    src={selectedClient.avatar}
                    alt={selectedClient.name}
                    adjustment={selectedClient.avatarAdjustment}
                    sizeClass="w-16 h-16"
                    className="rounded-2xl"
                  />
                  <div className="min-w-0">
                    <h3 className="font-serif text-xl text-white truncate">{selectedClient.name}</h3>
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mt-1">
                      <span className={`font-semibold ${getTierTextStyle(selectedClient.tier)}`}>
                        Categoria {selectedClient.tier}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{selectedClient.totalVisits} atendimentos</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onBookForClient(selectedClient.name, selectedClient.preferredProfessional)}
                  className="px-3.5 py-2 rounded-xl bg-[#e5c484]/15 hover:bg-[#e5c484]/25 border border-[#e5c484]/35 text-[#e5c484] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Agendar
                </button>
              </div>

              {onUpdateClient && (
                <MediaUploadControl
                  label="Foto do Cliente (ADM)"
                  helperText="Substitua ou ajuste a foto do cliente selecionado."
                  currentSrc={selectedClient.avatar}
                  adjustment={selectedClient.avatarAdjustment}
                  storageBucket="avatars"
                  storageFolder="clients"
                  previewAspect="square"
                  fallbackAlt={selectedClient.name}
                  onChangeMedia={({ src }) => onUpdateClient(selectedClient.id, { avatar: src })}
                  onChangeAdjustment={(adj) =>
                    onUpdateClient(selectedClient.id, { avatarAdjustment: adj })
                  }
                  onRemoveMedia={() =>
                    onUpdateClient(selectedClient.id, {
                      avatar: PORTRAIT_PRESETS[0].url,
                      avatarAdjustment: { position: 'center', fit: 'cover' },
                    })
                  }
                />
              )}

              {/* Contacts & Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/70 space-y-1">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#e5c484]" /> Telefone / WhatsApp
                  </span>
                  <p className="text-zinc-200 font-medium tabular-nums">{selectedClient.phone}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/70 space-y-1">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#e5c484]" /> E-mail
                  </span>
                  <p className="text-zinc-200 font-medium truncate">{selectedClient.email}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/70 space-y-1">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-[#dfd0c3]" /> Aniversário & Canal
                  </span>
                  <p className="text-zinc-200 font-medium tabular-nums">
                    {selectedClient.birthday} · Via {selectedClient.preferredChannel}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/70 space-y-1">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5 text-[#dfd0c3]" /> Profissional Favorito
                  </span>
                  <p className="text-zinc-200 font-medium">{selectedClient.preferredProfessional}</p>
                </div>
              </div>

              {/* Tier Quick Switcher */}
              <div className="flex items-center justify-between gap-3 py-3 border-y border-zinc-800/70">
                <span className="text-xs text-zinc-400">Classificação do perfil</span>
                <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                  {(['VIP', 'Recorrente', 'Novo', 'Inativo'] as ClientTier[]).map((tier) => (
                    <button
                      key={tier}
                      onClick={() => onUpdateClientTier(selectedClient.id, tier)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedClient.tier === tier
                          ? 'bg-[#e5c484] text-black font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>

              {/* Technical Notes & Favorite Services */}
              <div className="space-y-3">
                <div>
                  <h4 className="text-xs font-semibold text-[#dfd0c3] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#e5c484]" /> Ficha Técnica & Preferências
                  </h4>
                  <p className="text-xs text-zinc-300 leading-relaxed mt-1.5 bg-zinc-950/60 border border-zinc-800/70 rounded-xl p-3.5">
                    {selectedClient.technicalNotes}
                  </p>
                </div>

                <div className="text-xs text-zinc-400">
                  <span className="text-zinc-500">Serviços habituais: </span>
                  <span className="text-[#dfd0c3]">{selectedClient.favoriteServices.join(' · ')}</span>
                </div>
              </div>

              {/* Attendance History */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#e5c484]" /> Histórico de Atendimentos
                  </h4>
                  <span className="text-xs font-mono text-[#e5c484] tabular-nums">
                    Total: R$ {selectedClient.totalSpent.toLocaleString('pt-BR')}
                  </span>
                </div>

                {selectedClient.history.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800/70 text-xs text-zinc-500 text-center">
                    Ainda não há atendimentos registrados no histórico deste cliente.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {selectedClient.history.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800/70 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white">{item.service}</p>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            {item.date} · {item.professional}
                          </p>
                          {item.notes && (
                            <p className="text-[11px] text-[#b8a394] mt-1">{item.notes}</p>
                          )}
                        </div>
                        <span className="text-xs font-mono font-semibold text-[#e5c484] tabular-nums shrink-0">
                          R$ {item.value.toLocaleString('pt-BR')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-zinc-500">
              Selecione um cliente ao lado para visualizar contatos, ficha técnica e histórico.
            </div>
          )}
        </div>
      </div>

      {/* Visual Client Registration Modal */}
      {isRegisterModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsRegisterModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setIsRegisterModalOpen(false)}
              className="absolute top-5 right-5 text-zinc-400 hover:text-white p-1.5 rounded-lg bg-zinc-800/60 cursor-pointer"
              aria-label="Fechar modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#e5c484]/15 border border-[#e5c484]/30 flex items-center justify-center text-[#e5c484]">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-lg text-white">Cadastro de Cliente</h3>
                <p className="text-xs text-zinc-400">Adicione um novo perfil ao diretório do Salão da Lili</p>
              </div>
            </div>

            <form onSubmit={handleCreateClient} className="space-y-5">
              <div className="space-y-3">
                <MediaUploadControl
                  label="Foto de perfil do cliente"
                  helperText="Envie uma foto do dispositivo ou escolha um modelo rápido abaixo."
                  currentSrc={formAvatar}
                  adjustment={formAvatarAdj}
                  storageBucket="avatars"
                  storageFolder="clients"
                  previewAspect="square"
                  fallbackAlt={formName || 'Prévia'}
                  onChangeMedia={({ src }) => setFormAvatar(src)}
                  onChangeAdjustment={setFormAvatarAdj}
                  onRemoveMedia={() => setFormAvatar(PORTRAIT_PRESETS[0].url)}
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
                        title={preset.label}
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
                    placeholder="Ex: Sofia Alencar"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="(11) 99999-0000"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">E-mail</label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="cliente@exemplo.com"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Aniversário</label>
                    <input
                      type="text"
                      value={formBirthday}
                      onChange={(e) => setFormBirthday(e.target.value)}
                      placeholder="DD/MM"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Categoria</label>
                    <select
                      value={formTier}
                      onChange={(e) => setFormTier(e.target.value as ClientTier)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                    >
                      <option value="Novo">Novo</option>
                      <option value="Recorrente">Recorrente</option>
                      <option value="VIP">VIP</option>
                      <option value="Inativo">Inativo</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Canal Preferido</label>
                  <select
                    value={formChannel}
                    onChange={(e) => setFormChannel(e.target.value as 'WhatsApp' | 'Telefone' | 'E-mail')}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Telefone">Telefone</option>
                    <option value="E-mail">E-mail</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Profissional de Preferência</label>
                  <select
                    value={formProfessional}
                    onChange={(e) => setFormProfessional(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                  >
                    <option value="">Sem preferência definida</option>
                    {professionals.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Serviços Favoritos (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={formFavoriteServices}
                  onChange={(e) => setFormFavoriteServices(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Observações Técnicas & Preferências
                </label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Fórmulas, sensibilidades ou preferências de atendimento..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none resize-none"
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
                  className="px-5 py-2.5 rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold transition-all cursor-pointer"
                >
                  Salvar Cadastro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
