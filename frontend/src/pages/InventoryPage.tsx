import React, { useEffect, useState } from 'react';
import { inventoryApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { acknowledgeManagerNotification } from '../utils/managerNotifications';
import {
  InventoryItem,
  InventoryTransaction,
  InventoryTransactionType,
} from '../types';

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [lowStock, setLowStock] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Spare Part');
  const [quantityInStock, setQuantityInStock] = useState(10);
  const [unitOfMeasure, setUnitOfMeasure] = useState('piece');
  const [reorderLevel, setReorderLevel] = useState(5);
  const [unitCost, setUnitCost] = useState(250);
  const [supplierName, setSupplierName] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [itemsRes, lowRes, txRes] = await Promise.all([
        inventoryApi.list({ limit: 100 }),
        inventoryApi.listLowStock(),
        inventoryApi.listTransactions({ limit: 30 }),
      ]);
      setItems(itemsRes.data);
      setLowStock(lowRes);
      setTransactions(txRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const createdItem = await inventoryApi.create({
        sku,
        itemName,
        category,
        quantityInStock: Number(quantityInStock),
        unitOfMeasure,
        reorderLevel: Number(reorderLevel),
        unitCost: Number(unitCost),
        supplierName: supplierName || undefined,
      });
      if (isManager) {
        acknowledgeManagerNotification('inventory', createdItem.itemId);
      }
      setSku('');
      setItemName('');
      setSupplierName('');
      setMessage('Inventory item created.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleStockMovement = async (
    item: InventoryItem,
    transactionType: InventoryTransactionType,
  ) => {
    const qtyStr = window.prompt(
      `Enter ${transactionType} quantity for ${item.itemName} (current: ${item.quantityInStock} ${item.unitOfMeasure}):`,
      '5',
    );
    if (!qtyStr) return;
    const qty = Number(qtyStr);
    if (Number.isNaN(qty) || qty === 0) {
      setError('Quantity must be a valid non-zero number.');
      return;
    }
    const notes = window.prompt('Movement notes (optional):', '') || undefined;
    setError('');
    setMessage('');
    try {
      await inventoryApi.recordMovement(item.itemId, {
        transactionType,
        quantity: qty,
        notes,
      });
      if (isManager) acknowledgeManagerNotification('inventory', item.itemId);
      setMessage(`Recorded ${transactionType} for ${item.sku}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDelete = async (item: InventoryItem) => {
    if (!window.confirm(`Delete or deactivate "${item.itemName}"?`)) return;
    setError('');
    try {
      await inventoryApi.remove(item.itemId);
      if (isManager) acknowledgeManagerNotification('inventory', item.itemId);
      setMessage(`Processed removal for ${item.sku}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Inventory & Stock Monitoring</h2>
          <p className="page-subtitle">
            Track spare parts, fluids, reorder thresholds, and stock movement audit logs
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {lowStock.length > 0 && (
        <div className="alert alert-error">
          <strong>Low Stock Alert ({lowStock.length}):</strong>{' '}
          {lowStock
            .map(
              (i) =>
                `${i.itemName} (${i.quantityInStock} / reorder ${i.reorderLevel})`,
            )
            .join(', ')}
        </div>
      )}

      {isManager && (
        <div className="card">
          <h3 className="card-title">Add Inventory Item</h3>
          <form onSubmit={handleCreate}>
            <div className="form-grid">
              <div className="form-group">
                <label>SKU</label>
                <input
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="FLT-AIR-01"
                />
              </div>
              <div className="form-group">
                <label>Item Name</label>
                <input
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Engine Air Filter"
                />
              </div>
              <div className="form-group">
                <label>Category</label>
                <input
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Initial Stock</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={quantityInStock}
                  onChange={(e) => setQuantityInStock(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>Unit</label>
                <input
                  required
                  value={unitOfMeasure}
                  onChange={(e) => setUnitOfMeasure(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Reorder Level</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>Unit Cost (₱)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>Supplier</label>
                <input
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              Add Item
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Inventory Items</h3>
        {loading ? (
          <p>Loading inventory...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Stock</th>
                  <th>Reorder Level</th>
                  <th>Unit Cost</th>
                  {isManager && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.itemId}>
                    <td><strong>{item.sku}</strong></td>
                    <td>
                      {item.itemName}
                      {item.supplierName && (
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          Supplier: {item.supplierName}
                        </div>
                      )}
                    </td>
                    <td>{item.category}</td>
                    <td>
                      <strong>
                        {item.quantityInStock} {item.unitOfMeasure}
                      </strong>
                      {item.quantityInStock <= item.reorderLevel && (
                        <div>
                          <span className="badge badge-red">LOW STOCK</span>
                        </div>
                      )}
                    </td>
                    <td>{item.reorderLevel}</td>
                    <td>₱{Number(item.unitCost).toLocaleString()}</td>
                    {isManager && (
                      <td>
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleStockMovement(item, 'INCOMING')}
                          >
                            + Restock
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleStockMovement(item, 'ADJUSTMENT')}
                          >
                            Adjust
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(item)}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">Recent Stock Transactions</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th>Type</th>
                <th>Qty</th>
                <th>By</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.transactionId}>
                  <td>{new Date(tx.transactionDate).toLocaleString()}</td>
                  <td>{tx.inventoryItem?.itemName || `#${tx.itemId}`}</td>
                  <td>
                    <StatusBadge status={tx.transactionType} />
                  </td>
                  <td>{tx.quantity}</td>
                  <td>{tx.responsibleUser?.fullName || `#${tx.responsibleUserId}`}</td>
                  <td>{tx.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
