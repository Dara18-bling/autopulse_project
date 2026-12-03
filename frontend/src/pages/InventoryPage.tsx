import React, { useEffect, useState } from 'react';
import { ChevronDown, Filter, PackagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { inventoryApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { acknowledgeManagerNotification } from '../utils/managerNotifications';
import { InventoryItem, InventoryTransaction } from '../types';

type ItemForm = {
  sku: string;
  itemName: string;
  category: string;
  description: string;
  quantityInStock: number;
  unitOfMeasure: string;
  reorderLevel: number;
  unitCost: number;
  supplierName: string;
};

const EMPTY_FORM: ItemForm = {
  sku: '', itemName: '', category: 'Spare Part', description: '',
  quantityInStock: 0, unitOfMeasure: 'piece', reorderLevel: 5,
  unitCost: 0, supplierName: '',
};

type InventorySort = 'RECENT' | 'DATE_ADDED' | 'ITEM_NAME';

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [lowStock, setLowStock] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState<ItemForm>(EMPTY_FORM);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restockingItem, setRestockingItem] = useState<InventoryItem | null>(null);
  const [restockQuantity, setRestockQuantity] = useState(1);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<InventorySort>('RECENT');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [transactionPage, setTransactionPage] = useState(1);
  const [transactionTotalPages, setTransactionTotalPages] = useState(1);

  const loadAll = async (page = transactionPage) => {
    setLoading(true);
    try {
      const [itemsRes, lowRes, txRes] = await Promise.all([
        inventoryApi.list({ limit: 100 }),
        inventoryApi.listLowStock(),
        inventoryApi.listTransactions({ limit: 5, page }),
      ]);
      setItems(itemsRes.data);
      setLowStock(lowRes);
      setTransactions(txRes.data);
      setTransactionPage(txRes.meta.page);
      setTransactionTotalPages(txRes.meta.totalPages);
      setError('');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadAll(1); }, []);

  const openAddModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setError('');
    setIsItemModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setForm({
      sku: item.sku,
      itemName: item.itemName,
      category: item.category,
      description: item.description ?? '',
      quantityInStock: Number(item.quantityInStock),
      unitOfMeasure: item.unitOfMeasure,
      reorderLevel: Number(item.reorderLevel),
      unitCost: Number(item.unitCost),
      supplierName: item.supplierName ?? '',
    });
    setError('');
    setIsItemModalOpen(true);
  };

  const updateForm = (field: keyof ItemForm, value: string | number) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSaveItem = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const payload = {
        sku: form.sku,
        itemName: form.itemName,
        category: form.category,
        description: form.description || undefined,
        unitOfMeasure: form.unitOfMeasure,
        reorderLevel: Number(form.reorderLevel),
        hardLimit: 0,
        unitCost: Number(form.unitCost),
        supplierName: form.supplierName || undefined,
      };
      if (editingItem) {
        await inventoryApi.update(editingItem.itemId, payload);
        setMessage('Inventory item updated.');
        acknowledgeManagerNotification('inventory', editingItem.itemId);
      } else {
        const createdItem = await inventoryApi.create({ ...payload, quantityInStock: Number(form.quantityInStock) });
        setMessage('Inventory item created.');
        acknowledgeManagerNotification('inventory', createdItem.itemId);
      }
      setIsItemModalOpen(false);
      await loadAll(1);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!restockingItem) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await inventoryApi.recordMovement(restockingItem.itemId, {
        transactionType: 'RESTOCKED',
        quantity: Number(restockQuantity),
        notes: 'Restocked from inventory',
      });
      setMessage(`Restocked ${restockingItem.itemName} with ${restockQuantity} ${restockingItem.unitOfMeasure}.`);
      acknowledgeManagerNotification('inventory', restockingItem.itemId);
      setRestockingItem(null);
      await loadAll(1);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: InventoryItem) => {
    if (!window.confirm(`Delete or deactivate "${item.itemName}"?`)) return;
    setError('');
    try {
      await inventoryApi.remove(item.itemId);
      acknowledgeManagerNotification('inventory', item.itemId);
      setMessage(`Processed removal for ${item.sku}.`);
      await loadAll(1);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const searchText = search.trim().toLowerCase();
  const visibleItems = items
    .filter((item) => !searchText || [
      item.sku, item.itemName, item.category, item.description, item.supplierName,
      item.unitOfMeasure,
    ].some((value) => String(value ?? '').toLowerCase().includes(searchText)))
    .sort((first, second) => {
      if (sort === 'ITEM_NAME') return first.itemName.localeCompare(second.itemName);
      if (sort === 'DATE_ADDED') return new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime();
      return new Date(second.lastUpdated).getTime() - new Date(first.lastUpdated).getTime();
    });

  const stockStatus = (item: InventoryItem) => {
    const quantity = Number(item.quantityInStock);
    if (quantity <= 0) return { label: 'NO STOCK', status: 'OUT_OF_STOCK' };
    if (quantity <= Number(item.reorderLevel)) return { label: 'LOW STOCK', status: 'LOW_STOCK' };
    return { label: 'SUFFICIENT STOCK', status: 'ACTIVE' };
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Inventory &amp; Stock Monitoring</h2>
          <p className="page-subtitle">Track inventory items, stock thresholds, and stock movement history</p>
        </div>
        {isManager && <button type="button" className="btn btn-primary" onClick={openAddModal}><Plus size={16} /> Add Inventory Item</button>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      {lowStock.length > 0 && <div className="alert alert-error"><strong>Low Stock Alert ({lowStock.length}):</strong>{' '}{lowStock.map((item) => `${item.itemName} (${item.quantityInStock} / soft limit ${item.reorderLevel})`).join(', ')}</div>}

      <div className="card">
        <h3 className="card-title">Inventory Items</h3>
        {isManager && <div className="inventory-search-controls">
          <label className="reservation-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search inventory items" aria-label="Search inventory items" /></label>
          <div className="reservation-filter-control">
            <button type="button" className="btn btn-secondary reservation-filter-button" aria-expanded={isFilterOpen} onClick={() => setIsFilterOpen((open) => !open)}><Filter size={15} /> Filter <ChevronDown size={15} /></button>
            {isFilterOpen && <div className="reservation-filter-menu" role="group" aria-label="Sort inventory items">{([['RECENT', 'Recent'], ['DATE_ADDED', 'Date Added'], ['ITEM_NAME', 'Item Name']] as const).map(([value, label]) => <button type="button" key={value} className={sort === value ? 'active' : ''} aria-pressed={sort === value} onClick={() => { setSort(value); setIsFilterOpen(false); }}>{label}</button>)}</div>}
          </div>
        </div>}
        {loading ? <p>Loading inventory...</p> : <div className="table-wrap"><table>
          <thead><tr><th>SKU</th><th>Item</th><th>Category</th><th>Stock</th><th>Status</th><th>Unit Cost</th>{isManager && <th>Actions</th>}</tr></thead>
          <tbody>
            {visibleItems.length === 0 ? <tr><td colSpan={isManager ? 7 : 6}>{items.length ? 'No inventory items match your search.' : 'No inventory items found.'}</td></tr> : visibleItems.map((item) => {
              const status = stockStatus(item);
              return <tr key={item.itemId}>
                <td><strong>{item.sku}</strong></td>
                <td>{item.itemName}{item.supplierName && <div style={{ fontSize: 12, color: '#64748b' }}>Supplier: {item.supplierName}</div>}</td>
                <td>{item.category}</td>
                <td><strong>{item.quantityInStock} {item.unitOfMeasure}</strong></td>
                <td><span className={`badge ${status.status === 'OUT_OF_STOCK' ? 'badge-red' : status.status === 'LOW_STOCK' ? 'badge-amber' : 'badge-green'}`}>{status.label}</span></td>
                <td>₱{Number(item.unitCost).toLocaleString()}</td>
                {isManager && <td><div className="service-action-buttons">
                  <button type="button" className="btn btn-secondary btn-sm service-icon-button" onClick={() => openEditModal(item)} aria-label={`Edit ${item.itemName}`} title="Edit inventory item"><Pencil size={15} /></button>
                  <button type="button" className="btn btn-secondary btn-sm service-icon-button" onClick={() => { setRestockQuantity(1); setRestockingItem(item); }} aria-label={`Restock ${item.itemName}`} title="Restock inventory item"><PackagePlus size={15} /></button>
                  <button type="button" className="btn btn-danger btn-sm service-icon-button" onClick={() => void handleDelete(item)} aria-label={`Delete ${item.itemName}`} title="Delete inventory item"><Trash2 size={15} /></button>
                </div></td>}
              </tr>;
            })}
          </tbody>
        </table></div>}
      </div>

      <div className="card">
        <h3 className="card-title">Stock Transactions</h3>
        <div className="table-wrap"><table>
          <thead><tr><th>Date</th><th>Item</th><th>Type</th><th>Qty</th><th>By</th><th>Notes</th></tr></thead>
          <tbody>{transactions.length === 0 ? <tr><td colSpan={6}>No stock transactions found.</td></tr> : transactions.map((tx) => <tr key={tx.transactionId}>
            <td>{new Date(tx.transactionDate).toLocaleString()}</td><td>{tx.inventoryItem?.itemName || `#${tx.itemId}`}</td><td><StatusBadge status={tx.transactionType} /></td><td>{tx.quantity}</td><td>{tx.responsibleUser?.fullName || `#${tx.responsibleUserId}`}</td><td>{tx.notes || '—'}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="actions-row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={loading || transactionPage <= 1} onClick={() => void loadAll(transactionPage - 1)}>Previous</button>
          <span aria-live="polite">Page {transactionPage} of {transactionTotalPages}</span>
          <button type="button" className="btn btn-secondary btn-sm" disabled={loading || transactionPage >= transactionTotalPages} onClick={() => void loadAll(transactionPage + 1)}>Next</button>
        </div>
      </div>

      {isManager && isItemModalOpen && <div className="modal-backdrop service-editor-backdrop" onClick={() => !saving && setIsItemModalOpen(false)}>
        <section className="modal-panel service-edit-modal" role="dialog" aria-modal="true" aria-labelledby="inventory-modal-title" onClick={(event) => event.stopPropagation()}>
          <div className="service-editor-heading"><h3 id="inventory-modal-title">{editingItem ? 'Edit Inventory Item' : 'Add Inventory Item'}</h3><button type="button" className="btn btn-secondary btn-sm" aria-label="Close inventory item form" onClick={() => setIsItemModalOpen(false)} disabled={saving}><X size={16} /></button></div>
          <form onSubmit={handleSaveItem}>
            <div className="form-grid">
              <div className="form-group"><label>SKU</label><input required maxLength={40} value={form.sku} onChange={(event) => updateForm('sku', event.target.value)} /></div>
              <div className="form-group"><label>Item Name</label><input required maxLength={120} value={form.itemName} onChange={(event) => updateForm('itemName', event.target.value)} /></div>
              <div className="form-group"><label>Category</label><input required maxLength={50} value={form.category} onChange={(event) => updateForm('category', event.target.value)} /></div>
              <div className="form-group"><label>Description</label><input value={form.description} onChange={(event) => updateForm('description', event.target.value)} /></div>
              {!editingItem && <div className="form-group"><label>Stock Quantity</label><input type="number" min={0} step={1} required value={form.quantityInStock} onChange={(event) => updateForm('quantityInStock', Number(event.target.value))} /></div>}
              <div className="form-group"><label>Unit</label><input required maxLength={20} value={form.unitOfMeasure} onChange={(event) => updateForm('unitOfMeasure', event.target.value)} /></div>
              <div className="form-group"><label>Reorder Level (Low Stock)</label><input type="number" min={0} step={1} required value={form.reorderLevel} onChange={(event) => updateForm('reorderLevel', Number(event.target.value))} /></div>
              <div className="form-group"><label>Unit Cost (₱)</label><input type="number" min={0} step="0.01" required value={form.unitCost} onChange={(event) => updateForm('unitCost', Number(event.target.value))} /></div>
              <div className="form-group"><label>Supplier</label><input maxLength={150} value={form.supplierName} onChange={(event) => updateForm('supplierName', event.target.value)} /></div>
            </div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <div className="service-editor-actions"><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}</button><button type="button" className="btn btn-secondary" onClick={() => setIsItemModalOpen(false)} disabled={saving}>Cancel</button></div>
          </form>
        </section>
      </div>}

      {isManager && restockingItem && <div className="modal-backdrop service-editor-backdrop" onClick={() => !saving && setRestockingItem(null)}>
        <section className="modal-panel service-edit-modal" role="dialog" aria-modal="true" aria-labelledby="restock-modal-title" onClick={(event) => event.stopPropagation()}>
          <div className="service-editor-heading"><h3 id="restock-modal-title">Restock {restockingItem.itemName}</h3><button type="button" className="btn btn-secondary btn-sm" aria-label="Close restock form" onClick={() => setRestockingItem(null)} disabled={saving}><X size={16} /></button></div>
          <form onSubmit={(event) => void handleRestock(event)}>
            <div className="form-group"><label htmlFor="restock-quantity">Quantity ({restockingItem.unitOfMeasure})</label><input id="restock-quantity" type="number" min={1} step={1} required value={restockQuantity} onChange={(event) => setRestockQuantity(Number(event.target.value))} /></div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <div className="service-editor-actions"><button type="submit" className="btn btn-primary" disabled={saving || restockQuantity < 1}>{saving ? 'Restocking...' : 'Restock'}</button><button type="button" className="btn btn-secondary" onClick={() => setRestockingItem(null)} disabled={saving}>Cancel</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
};
