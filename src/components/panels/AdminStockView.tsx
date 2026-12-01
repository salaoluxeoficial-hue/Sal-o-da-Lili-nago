import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  CheckCircle2,
  DollarSign,
  Edit3,
  History,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { StockItem, StockMovement } from '../../types/salon';
import { ConfirmModal } from '../modals/ConfirmModal';
import { isSupabaseConfigured } from '../../utils/supabaseClient';

interface AdminStockViewProps {
  stockItems: StockItem[];
  movements: StockMovement[];
  onSaveItem: (
    item: Omit<StockItem, 'id' | 'status'> & { id?: string }
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteItem: (itemId: string) => Promise<{ ok: boolean; message: string }>;
  onRegisterMovement: (params: {
    item: StockItem;
    type: StockMovement['type'];
    amount: number;
    reason: string;
  }) => Promise<{ ok: boolean; message: string }>;
}

export const AdminStockView: React.FC<AdminStockViewProps> = ({
  stockItems,
  movements,
  onSaveItem,
  onDeleteItem,
  onRegisterMovement,
}) => {
  const [tab, setTab] = useState<'items' | 'movements'>('items');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | StockItem['status']>('Todos');

  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Cosméticos');
  const [brand, setBrand] = useState('');
  const [unit, setUnit] = useState('un.');
  const [quantity, setQuantity] = useState('0');
  const [minAlert, setMinAlert] = useState('3');
  const [unitCost, setUnitCost] = useState('0');

  const [movementTarget, setMovementTarget] = useState<StockItem | null>(null);
  const [movementType, setMovementType] = useState<StockMovement['type']>('OUT');
  const [movementAmount, setMovementAmount] = useState('1');
  const [movementReason, setMovementReason] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<StockItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const resetItemForm = () => {
    setEditingItemId(null);
    setName('');
    setCategory('Cosméticos');
    setBrand('');
    setUnit('un.');
    setQuantity('0');
    setMinAlert('3');
    setUnitCost('0');
  };

  const openCreate = () => {
    resetItemForm();
    setShowItemForm(true);
    setFeedback(null);
  };

  const openEdit = (item: StockItem) => {
    setEditingItemId(item.id);
    setName(item.name);
    setCategory(item.category);
    setBrand(item.brand ?? '');
    setUnit(item.unit);
    setQuantity(String(item.quantity));
    setMinAlert(String(item.minAlert));
    setUnitCost(String(item.unitCost ?? 0));
    setShowItemForm(true);
    setFeedback(null);
  };

  const handleItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFeedback({ type: 'error', text: 'Informe o nome do produto ou insumo.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const res = await onSaveItem({
      id: editingItemId ?? undefined,
      name: name.trim(),
      category: category.trim() || 'Cosméticos',
      brand: brand.trim(),
      unit: unit.trim() || 'un.',
      quantity: Math.max(0, Number(quantity) || 0),
      minAlert: Math.max(0, Number(minAlert) || 0),
      unitCost: Math.max(0, Number(unitCost) || 0),
    });
    setSaving(false);

    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) {
      setShowItemForm(false);
      resetItemForm();
    }
  };

  const handleMovementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementTarget) return;

    const val = Number(movementAmount);
    if (!Number.isFinite(val) || val < 0) {
      setFeedback({ type: 'error', text: 'Informe uma quantidade válida.' });
      return;
    }
    if (!movementReason.trim()) {
      setFeedback({ type: 'error', text: 'Informe o motivo da movimentação.' });
      return;
    }

    setSaving(true);
    const res = await onRegisterMovement({
      item: movementTarget,
      type: movementType,
      amount: val,
      reason: movementReason.trim(),
    });
    setSaving(false);

    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) {
      setMovementTarget(null);
      setMovementAmount('1');
      setMovementReason('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const item = confirmDelete;
    setConfirmDelete(null);
    const res = await onDeleteItem(item.id);
    setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockItems.filter((item) => {
      if (statusFilter !== 'Todos' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.brand ?? '').toLowerCase().includes(q)
      );
    });
  }, [stockItems, search, statusFilter]);

  const criticalCount = stockItems.filter((i) => i.status === 'Crítico').length;
  const attentionCount = stockItems.filter((i) => i.status === 'Atenção').length;
  const totalValue = stockItems.reduce(
    (sum, item) => sum + item.quantity * (item.unitCost ?? 0),
    0
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif text-white">Controle de Estoque & Insumos</h2>
          <p className="text-sm text-zinc-400">
            Gerencie insumos profissionais, alertas de reposição e histórico de entradas e saídas.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-[#b6914e] text-black text-xs font-bold shadow-lg shadow-amber-500/15 hover:opacity-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Produto / Insumo</span>
        </button>
      </div>

      {!isSupabaseConfigured && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
          Banco de dados não configurado neste ambiente. Conecte o Supabase para salvar e acompanhar movimentações de estoque.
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
            <span>Itens Cadastrados</span>
            <Boxes className="w-4 h-4 text-[#e5c484]" />
          </div>
          <p className="mt-2 text-2xl font-serif text-white tabular-nums">{stockItems.length}</p>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Alertas de Reposição</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                criticalCount > 0 ? 'text-red-400' : attentionCount > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
          </div>
          <p className="mt-2 text-2xl font-serif text-white tabular-nums">
            {criticalCount + attentionCount}
            <span className="ml-2 text-xs font-sans text-zinc-400">
              ({criticalCount} críticos)
            </span>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Valor Estimado em Estoque</span>
            <DollarSign className="w-4 h-4 text-[#e5c484]" />
          </div>
          <p className="mt-2 text-2xl font-serif text-[#e5c484] tabular-nums">
            R$ {totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Formulário Item */}
      {showItemForm && (
        <form
          onSubmit={handleItemSubmit}
          className="p-5 sm:p-6 rounded-2xl bg-zinc-900/80 border border-[#e5c484]/35 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="font-serif text-lg text-[#e5c484]">
              {editingItemId ? 'Editar Item de Estoque' : 'Cadastrar Produto / Insumo'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowItemForm(false);
                resetItemForm();
              }}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Nome do Item *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ex: Pó Descolorante 500g"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Categoria</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Cosméticos / Coloração / Unhas"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Marca</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ex: Kérastase / L'Oréal"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Quantidade Atual</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Unidade</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="un. / frasco / L"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Alerta Mín.</label>
                <input
                  type="number"
                  min="0"
                  value={minAlert}
                  onChange={(e) => setMinAlert(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Custo Unitário (R$)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white outline-none focus:border-[#e5c484]/60"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowItemForm(false);
                resetItemForm();
              }}
              className="px-4 py-2 rounded-xl bg-zinc-800 text-xs text-zinc-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-[#b6914e] text-black text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Salvando...' : editingItemId ? 'Atualizar Item' : 'Adicionar ao Estoque'}
            </button>
          </div>
        </form>
      )}

      {/* Modal de Movimentação */}
      {movementTarget && (
        <form
          onSubmit={handleMovementSubmit}
          className="p-5 rounded-2xl bg-zinc-900/90 border border-[#e5c484]/40 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div>
              <h3 className="font-serif text-base text-[#e5c484]">
                Movimentar Estoque · {movementTarget.name}
              </h3>
              <p className="text-xs text-zinc-400">
                Saldo atual: {movementTarget.quantity} {movementTarget.unit}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMovementTarget(null)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Tipo</label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as StockMovement['type'])}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="IN">Entrada (+)</option>
                <option value="OUT">Saída / Consumo (-)</option>
                <option value="ADJUST">Ajuste de Inventário (=)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">
                {movementType === 'ADJUST' ? 'Novo Saldo Final' : 'Quantidade'}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={movementAmount}
                onChange={(e) => setMovementAmount(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">Motivo / Observação *</label>
              <input
                type="text"
                value={movementReason}
                onChange={(e) => setMovementReason(e.target.value)}
                required
                placeholder="Ex: Reposição nota 412 / Uso em atendimento"
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMovementTarget(null)}
              className="px-4 py-2 rounded-xl bg-zinc-800 text-xs text-zinc-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-[#b6914e] text-black text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Registrando...' : 'Confirmar Movimentação'}
            </button>
          </div>
        </form>
      )}

      {/* Abas Itens / Histórico */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              tab === 'items'
                ? 'bg-[#e5c484]/20 text-[#e5c484] border border-[#e5c484]/45'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Produtos em Estoque ({stockItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              tab === 'movements'
                ? 'bg-[#e5c484]/20 text-[#e5c484] border border-[#e5c484]/45'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Histórico de Movimentações ({movements.length})</span>
          </button>
        </div>

        {tab === 'items' && (
          <div className="flex flex-wrap gap-2 items-center">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800">
              <Search className="w-3.5 h-3.5 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar item..."
                className="bg-transparent border-none outline-none text-xs text-white w-36 sm:w-48"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'Todos' | StockItem['status'])}
              className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200"
            >
              <option value="Todos">Todos os níveis</option>
              <option value="Crítico">Crítico</option>
              <option value="Atenção">Atenção</option>
              <option value="Adequado">Adequado</option>
            </select>
          </div>
        )}
      </div>

      {tab === 'items' ? (
        filteredItems.length === 0 ? (
          <div className="p-8 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center space-y-2">
            <Boxes className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm text-zinc-300 font-medium">Nenhum item no estoque</p>
            <p className="text-xs text-zinc-500">
              Adicione produtos ou insumos para controlar quantidades mínimas e reposição.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-zinc-900/70 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-medium text-sm text-white">{item.name}</h4>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${
                        item.status === 'Crítico'
                          ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                          : item.status === 'Atenção'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {item.category}
                    {item.brand ? ` · ${item.brand}` : ''} · Alerta mínimo: {item.minAlert} {item.unit}
                    {item.unitCost ? ` · Custo: R$ ${item.unitCost.toFixed(2)}` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <div className="text-right">
                    <span className="block text-[10px] text-zinc-500">Saldo Atual</span>
                    <span className="text-base font-semibold text-[#e5c484] tabular-nums">
                      {item.quantity} {item.unit}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMovementTarget(item);
                        setMovementType('IN');
                        setMovementAmount('1');
                        setMovementReason('');
                      }}
                      className="p-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                      title="Registrar Entrada"
                    >
                      <ArrowUpCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMovementTarget(item);
                        setMovementType('OUT');
                        setMovementAmount('1');
                        setMovementReason('');
                      }}
                      className="p-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 cursor-pointer"
                      title="Registrar Saída"
                    >
                      <ArrowDownCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMovementTarget(item);
                        setMovementType('ADJUST');
                        setMovementAmount(String(item.quantity));
                        setMovementReason('Ajuste de inventário');
                      }}
                      className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                      title="Ajustar Saldo"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                      title="Editar item"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      className="p-2 rounded-lg bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"
                      title="Excluir item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : movements.length === 0 ? (
        <div className="p-8 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center text-xs text-zinc-500">
          Nenhuma movimentação registrada ainda.
        </div>
      ) : (
        <div className="space-y-2">
          {movements.map((mov) => (
            <div
              key={mov.id}
              className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-medium text-white">
                  {mov.stockItemName}{' '}
                  <span
                    className={`ml-1.5 font-semibold ${
                      mov.type === 'IN'
                        ? 'text-emerald-300'
                        : mov.type === 'OUT'
                        ? 'text-amber-300'
                        : 'text-sky-300'
                    }`}
                  >
                    ({mov.type === 'IN' ? '+' : mov.type === 'OUT' ? '-' : '='}{' '}
                    {Math.abs(mov.quantityDelta)})
                  </span>
                </p>
                <p className="text-zinc-400 mt-0.5">
                  {mov.reason} · Saldo: {mov.previousQuantity} → {mov.newQuantity}
                  {mov.createdByName ? ` · Por ${mov.createdByName}` : ''}
                </p>
              </div>
              <span className="text-[11px] text-zinc-500 shrink-0">
                {new Date(mov.createdAt).toLocaleString('pt-BR')}
              </span>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmDelete)}
        title="Excluir item de estoque"
        message={
          confirmDelete
            ? `Tem certeza que deseja excluir "${confirmDelete.name}" do controle de estoque?`
            : ''
        }
        confirmLabel="Excluir Item"
        isDestructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
