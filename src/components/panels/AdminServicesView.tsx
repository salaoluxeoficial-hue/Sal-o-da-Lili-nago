import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ImageAdjustment,
  ProfessionalProfile,
  ServiceCatalogItem,
} from '../../types/salon';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { ConfirmModal } from '../modals/ConfirmModal';
import { isSupabaseConfigured } from '../../utils/supabaseClient';

interface AdminServicesViewProps {
  services: ServiceCatalogItem[];
  professionals: ProfessionalProfile[];
  onSaveService: (
    service: Omit<ServiceCatalogItem, 'id'> & { id?: string }
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteService: (serviceId: string) => Promise<{ ok: boolean; message: string }>;
}

const CATEGORIES: ServiceCatalogItem['category'][] = ['Cabelo', 'Estética', 'Unhas'];

export const AdminServicesView: React.FC<AdminServicesViewProps> = ({
  services,
  professionals,
  onSaveService,
  onDeleteService,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | ServiceCatalogItem['category']>('Todas');
  const [statusFilter, setStatusFilter] = useState<'Todos' | 'Ativos' | 'Inativos'>('Todos');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceCatalogItem['category']>('Cabelo');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('150');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [commissionRate, setCommissionRate] = useState('45');
  const [requiresDeposit, setRequiresDeposit] = useState(true);
  const [depositPercentage, setDepositPercentage] = useState('50');
  const [active, setActive] = useState(true);
  const [professionalIds, setProfessionalIds] = useState<string[]>([]);
  const [image, setImage] = useState('');
  const [imageAdjustment, setImageAdjustment] = useState<ImageAdjustment>({
    position: 'center',
    fit: 'cover',
  });

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ServiceCatalogItem | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Cabelo');
    setDescription('');
    setPrice('150');
    setDurationMinutes('60');
    setCommissionRate('45');
    setRequiresDeposit(true);
    setDepositPercentage('50');
    setActive(true);
    setProfessionalIds([]);
    setImage('');
    setImageAdjustment({ position: 'center', fit: 'cover' });
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
    setFeedback(null);
  };

  const openEdit = (item: ServiceCatalogItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setDescription(item.description);
    setPrice(String(item.price));
    setDurationMinutes(String(item.durationMinutes));
    setCommissionRate(String(item.commissionRate));
    setRequiresDeposit(item.requiresDeposit);
    setDepositPercentage(String(item.depositPercentage));
    setActive(item.active);
    setProfessionalIds(item.professionalIds ?? []);
    setImage(item.image ?? '');
    setImageAdjustment(item.imageAdjustment ?? { position: 'center', fit: 'cover' });
    setShowForm(true);
    setFeedback(null);
  };

  const toggleProfessional = (profId: string) => {
    setProfessionalIds((prev) =>
      prev.includes(profId) ? prev.filter((id) => id !== profId) : [...prev, profId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFeedback({ type: 'error', text: 'Informe o nome do serviço.' });
      return;
    }

    const parsedPrice = Number(price);
    const parsedDuration = Number(durationMinutes);
    const parsedCommission = Number(commissionRate);
    const parsedDeposit = Number(depositPercentage);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFeedback({ type: 'error', text: 'Informe um valor válido em reais.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const res = await onSaveService({
      id: editingId ?? undefined,
      name: name.trim(),
      category,
      description: description.trim(),
      price: parsedPrice,
      durationMinutes: Math.max(15, parsedDuration || 60),
      commissionRate: Math.min(95, Math.max(0, parsedCommission || 40)),
      requiresDeposit,
      depositPercentage: requiresDeposit ? Math.min(100, Math.max(5, parsedDeposit || 50)) : 0,
      active,
      professionalIds,
      image: image.trim() || undefined,
      imageAdjustment,
    });
    setSaving(false);

    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) {
      setShowForm(false);
      resetForm();
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    const res = await onDeleteService(target.id);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
  };

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (categoryFilter !== 'Todas' && s.category !== categoryFilter) return false;
      if (statusFilter === 'Ativos' && !s.active) return false;
      if (statusFilter === 'Inativos' && s.active) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [services, search, categoryFilter, statusFilter]);

  const activeCount = services.filter((s) => s.active).length;
  const avgPrice =
    services.length > 0
      ? services.reduce((acc, s) => acc + s.price, 0) / services.length
      : 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif text-white">Catálogo de Serviços</h2>
          <p className="text-sm text-zinc-400">
            Cadastre procedimentos, durações, comissões, sinais e equipe habilitada.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-[#b6914e] text-black text-xs font-bold shadow-lg shadow-amber-500/15 hover:opacity-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Serviço</span>
        </button>
      </div>

      {!isSupabaseConfigured && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
          Banco de dados não configurado neste ambiente. Conecte o Supabase para salvar e sincronizar serviços permanentemente.
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPIs reais */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Serviços Cadastrados</span>
            <Package className="w-4 h-4 text-[#e5c484]" />
          </div>
          <p className="mt-2 text-2xl font-serif text-white tabular-nums">{services.length}</p>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Ativos para Agendamento</span>
            <Sparkles className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-serif text-emerald-300 tabular-nums">{activeCount}</p>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Ticket Médio do Catálogo</span>
            <DollarSign className="w-4 h-4 text-[#e5c484]" />
          </div>
          <p className="mt-2 text-2xl font-serif text-[#e5c484] tabular-nums">
            R$ {avgPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Formulário de Criação/Edição */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 rounded-2xl bg-zinc-900/80 border border-[#e5c484]/35 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="font-serif text-lg text-[#e5c484]">
              {editingId ? 'Editar Serviço' : 'Cadastrar Novo Serviço'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Nome do Serviço *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Mechas Iluminadas Signature"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ServiceCatalogItem['category'])}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Preço (R$)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Duração (min)</label>
                <input
                  type="number"
                  min="15"
                  step="15"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Comissão (%)</label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400">Descrição do Ritual / Procedimento</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhe etapas, produtos utilizados e diferenciais do atendimento..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">Exigir Sinal na Reserva</span>
                <button
                  type="button"
                  onClick={() => setRequiresDeposit((prev) => !prev)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    requiresDeposit
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {requiresDeposit ? 'Sim' : 'Não'}
                </button>
              </div>
              {requiresDeposit && (
                <div className="space-y-1">
                  <label className="text-[11px] text-zinc-400">Percentual do Sinal (%)</label>
                  <input
                    type="number"
                    min="5"
                    max="100"
                    value={depositPercentage}
                    onChange={(e) => setDepositPercentage(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                <span className="text-xs font-medium text-zinc-200">Serviço Ativo</span>
                <button
                  type="button"
                  onClick={() => setActive((prev) => !prev)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#e5c484]/20 text-[#e5c484] border border-[#e5c484]/40'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {active ? 'Ativo' : 'Pausado'}
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
              <p className="text-xs font-medium text-zinc-200">Profissionais Habilitadas</p>
              {professionals.length === 0 ? (
                <p className="text-[11px] text-zinc-500">Nenhuma profissional cadastrada no momento.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {professionals.map((prof) => {
                    const selected = professionalIds.includes(prof.id);
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => toggleProfessional(prof.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#e5c484]/20 border-[#e5c484]/60 text-[#e5c484]'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {prof.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <MediaUploadControl
            label="Foto ilustrativa do serviço"
            fallbackAlt={name || 'Serviço Salão da Lili'}
            currentSrc={image}
            adjustment={imageAdjustment}
            storageBucket="public-media"
            storageFolder="services"
            onChangeMedia={({ src }) => setImage(src)}
            onChangeAdjustment={setImageAdjustment}
            onRemoveMedia={() => setImage('')}
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-[#b6914e] text-black text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Cadastrar Serviço'}
            </button>
          </div>
        </form>
      )}

      {/* Filtros */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar serviço por nome ou categoria..."
            className="bg-transparent border-none outline-none text-xs text-white w-full placeholder-zinc-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(['Todas', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#e5c484]/20 border-[#e5c484]/50 text-[#e5c484]'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Todos' | 'Ativos' | 'Inativos')}
            className="px-3 py-1.5 rounded-xl text-xs bg-zinc-900 border border-zinc-800 text-zinc-200 outline-none"
          >
            <option value="Todos">Todos os status</option>
            <option value="Ativos">Somente ativos</option>
            <option value="Inativos">Somente pausados</option>
          </select>
        </div>
      </div>

      {/* Lista de Serviços */}
      {filteredServices.length === 0 ? (
        <div className="p-8 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center space-y-2">
          <Package className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm text-zinc-300 font-medium">Nenhum serviço encontrado</p>
          <p className="text-xs text-zinc-500">
            Cadastre o primeiro serviço usando o botão "Novo Serviço" ou ajuste os filtros acima.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredServices.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800 hover:border-[#e5c484]/35 transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] uppercase tracking-wider text-[#b8a394]">
                      {item.category}
                    </span>
                    <h3 className="font-serif text-base text-white truncate">{item.name}</h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold shrink-0 ${
                      item.active
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {item.active ? 'Ativo' : 'Pausado'}
                  </span>
                </div>

                {item.description && (
                  <p className="text-xs text-zinc-400 line-clamp-2">{item.description}</p>
                )}

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800/70 text-xs">
                  <div>
                    <span className="block text-[10px] text-zinc-500">Valor</span>
                    <span className="font-semibold text-[#e5c484] tabular-nums">
                      R$ {item.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500">Duração</span>
                    <span className="inline-flex items-center gap-1 text-zinc-200 tabular-nums">
                      <Clock className="w-3 h-3 text-zinc-500" />
                      {item.durationMinutes} min
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500">Comissão</span>
                    <span className="text-zinc-200 tabular-nums">{item.commissionRate}%</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/60">
                <span className="text-[11px] text-zinc-400">
                  {item.requiresDeposit
                    ? `Sinal de ${item.depositPercentage}%`
                    : 'Sem sinal antecipado'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                    title="Editar serviço"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(item)}
                    className="p-2 rounded-lg bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"
                    title="Excluir serviço"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmDelete)}
        title="Excluir serviço"
        message={
          confirmDelete
            ? `Tem certeza que deseja remover "${confirmDelete.name}" do catálogo do Salão da Lili?`
            : ''
        }
        confirmLabel="Excluir Serviço"
        isDestructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
