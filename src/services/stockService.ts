import { StockItem, StockMovement } from '../types/salon';
import {
  ServiceResult,
  errResult,
  isValidUUID,
  mapSupabaseError,
  okResult,
  requireSupabase,
} from './supabaseHelpers';

export function computeStockStatus(
  quantity: number,
  minAlert: number
): StockItem['status'] {
  if (quantity <= Math.max(1, minAlert * 0.5)) return 'Crítico';
  if (quantity <= minAlert) return 'Atenção';
  return 'Adequado';
}

function mapStockItemRow(row: Record<string, unknown>): StockItem {
  const qty = Number(row.quantity ?? 0);
  const minAlert = Number(row.min_alert ?? 2);
  return {
    id: String(row.id),
    name: String(row.name || ''),
    category: String(row.category || 'Cosméticos'),
    brand: row.brand ? String(row.brand) : '',
    unit: String(row.unit || 'un.'),
    quantity: qty,
    minAlert,
    unitCost: Number(row.unit_cost ?? 0),
    status: computeStockStatus(qty, minAlert),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapStockMovementRow(
  row: Record<string, unknown>,
  itemNameFallback = 'Item de estoque'
): StockMovement {
  return {
    id: String(row.id),
    stockItemId: String(row.stock_item_id),
    stockItemName: row.stock_item_name ? String(row.stock_item_name) : itemNameFallback,
    type: (row.movement_type as StockMovement['type']) || 'ADJUST',
    quantityDelta: Number(row.quantity_delta ?? 0),
    previousQuantity: Number(row.previous_quantity ?? 0),
    newQuantity: Number(row.new_quantity ?? 0),
    reason: String(row.reason || ''),
    createdByName: row.created_by_name ? String(row.created_by_name) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function fetchStockItems(): Promise<ServiceResult<StockItem[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('stock_items')
      .select('*')
      .order('name', { ascending: true })
      .limit(200);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapStockItemRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao carregar estoque: ${msg}`);
  }
}

export async function upsertStockItem(
  item: Omit<StockItem, 'id' | 'status'> & { id?: string }
): Promise<ServiceResult<StockItem>> {
  if (!item.name.trim()) {
    return errResult('INVALID_INPUT', 'Informe o nome do produto/insumo.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const payload = {
      name: item.name.trim(),
      category: item.category.trim() || 'Cosméticos',
      brand: item.brand?.trim() || '',
      unit: item.unit.trim() || 'un.',
      quantity: Math.max(0, Number(item.quantity) || 0),
      min_alert: Math.max(0, Number(item.minAlert) || 0),
      unit_cost: Math.max(0, Number(item.unitCost) || 0),
      updated_at: new Date().toISOString(),
    };

    const query =
      item.id && isValidUUID(item.id)
        ? sb.client.from('stock_items').update(payload).eq('id', item.id).select('*').single()
        : sb.client.from('stock_items').insert(payload).select('*').single();

    const { data, error } = await query;
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult(mapStockItemRow(data as Record<string, unknown>), 'Item salvo no estoque.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao salvar item de estoque: ${msg}`);
  }
}

export async function registerStockMovement(params: {
  item: StockItem;
  type: StockMovement['type'];
  amount: number;
  reason: string;
  actorName: string;
}): Promise<ServiceResult<{ updatedItem: StockItem; movement: StockMovement }>> {
  const val = Number(params.amount);
  if (!Number.isFinite(val) || val < 0) {
    return errResult('INVALID_INPUT', 'Informe uma quantidade válida.');
  }
  if (!params.reason.trim()) {
    return errResult('INVALID_INPUT', 'Informe o motivo da movimentação de estoque.');
  }

  const previousQuantity = params.item.quantity;
  let newQuantity = previousQuantity;
  let quantityDelta = val;

  if (params.type === 'IN') {
    newQuantity = previousQuantity + val;
    quantityDelta = val;
  } else if (params.type === 'OUT') {
    if (val > previousQuantity) {
      return errResult('INVALID_INPUT', 'Saída maior do que a quantidade disponível em estoque.');
    }
    newQuantity = previousQuantity - val;
    quantityDelta = -val;
  } else {
    newQuantity = val;
    quantityDelta = val - previousQuantity;
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  if (!isValidUUID(params.item.id)) {
    return errResult('INVALID_INPUT', 'Identificador de estoque inválido.');
  }

  try {
    const { data: updatedRow, error: updErr } = await sb.client
      .from('stock_items')
      .update({
        quantity: newQuantity,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.item.id)
      .select('*')
      .single();

    if (updErr) {
      const mapped = mapSupabaseError(updErr);
      return errResult(mapped.code, mapped.message);
    }

    const { data: movRow, error: movErr } = await sb.client
      .from('stock_movements')
      .insert({
        stock_item_id: params.item.id,
        movement_type: params.type,
        quantity_delta: quantityDelta,
        previous_quantity: previousQuantity,
        new_quantity: newQuantity,
        reason: params.reason.trim(),
        created_by_name: params.actorName,
      })
      .select('*')
      .single();

    if (movErr) {
      const mapped = mapSupabaseError(movErr);
      return errResult(mapped.code, mapped.message);
    }

    const updatedItem = mapStockItemRow(updatedRow as Record<string, unknown>);
    return okResult({
      updatedItem,
      movement: mapStockMovementRow(movRow as Record<string, unknown>, updatedItem.name),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao movimentar estoque: ${msg}`);
  }
}

export async function fetchStockMovements(): Promise<ServiceResult<StockMovement[]>> {
  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { data, error } = await sb.client
      .from('stock_movements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }

    return okResult((data ?? []).map((r) => mapStockMovementRow(r as Record<string, unknown>)));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao buscar movimentações: ${msg}`);
  }
}

export async function deleteStockItem(itemId: string): Promise<ServiceResult<void>> {
  if (!isValidUUID(itemId)) {
    return errResult('INVALID_INPUT', 'Identificador de item inválido.');
  }

  const sb = requireSupabase();
  if (!sb.ok) return sb.result;

  try {
    const { error } = await sb.client.from('stock_items').delete().eq('id', itemId);
    if (error) {
      const mapped = mapSupabaseError(error);
      return errResult(mapped.code, mapped.message);
    }
    return okResult(undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return errResult('CONNECTION_ERROR', `Erro ao excluir item de estoque: ${msg}`);
  }
}
