import React, { useEffect, useState } from 'react';
import { Pencil, RefreshCw, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { billingApi, inventoryApi, vehicleServicesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { PageNotificationAlert } from '../components/PageNotificationAlert';
import { TablePagination, TABLE_PAGE_SIZE } from '../components/TablePagination';
import { confirmAction } from '../utils/confirmAction';
import { useAuth } from '../context/AuthContext';
import { Appointment, InventoryItem, ServiceProgress } from '../types';

const NEXT_STAGE_OPTIONS: Record<string, ServiceProgress[]> = {
  NONE: ['VEHICLE_RECEIVED', 'UNDER_INSPECTION'],
  VEHICLE_RECEIVED: ['UNDER_INSPECTION', 'IN_PROGRESS'],
  UNDER_INSPECTION: ['IN_PROGRESS', 'COMPLETED'],
  IN_PROGRESS: ['UNDER_INSPECTION', 'COMPLETED'],
  COMPLETED: ['UNDER_INSPECTION'],
  RELEASED: [],
};

export const VehicleServicesPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canEdit = user?.role === 'TECHNICIAN' || user?.role === 'WORKSHOP_MANAGER';
  const [services, setServices] = useState<Appointment[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');
  const [servicePage, setServicePage] = useState(1);
  const [partPage, setPartPage] = useState(1);

  const [serviceProgress, setServiceProgress] = useState<ServiceProgress | ''>('');
  const [odometerReading, setOdometerReading] = useState('');
  const [laborHours, setLaborHours] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [repairNotes, setRepairNotes] = useState('');

  const [partItemId, setPartItemId] = useState('');
  const [partQty, setPartQty] = useState(1);
  const [editingPartId, setEditingPartId] = useState<number | null>(null);
  const [editingPartQty, setEditingPartQty] = useState('');

  const searchText = serviceSearch.trim().toLowerCase();
  const visibleServices = services.filter((service) => {
    if (!searchText) return true;
    return [
      service.appointmentId,
      service.vehicle?.plateNumber,
      service.vehicle?.make,
      service.vehicle?.model,
      service.serviceNameSnapshot,
      service.serviceType?.serviceName,
      service.technician?.user?.fullName,
      service.status,
      service.serviceProgress,
    ].some((value) => String(value ?? '').toLowerCase().includes(searchText));
  });
  const pageServices = visibleServices.slice((servicePage - 1) * TABLE_PAGE_SIZE, servicePage * TABLE_PAGE_SIZE);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await vehicleServicesApi.list({ limit: 100 });
      setServices(res.data);
      if (canEdit) {
        const invRes = await inventoryApi.list({ limit: 100 });
        setInventory(invRes.data);
      }
      if (selected) {
        const refreshed = await vehicleServicesApi.getOne(selected.appointmentId);
        syncSelected(refreshed);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const syncSelected = (appt: Appointment) => {
    setSelected(appt);
    setPartPage(1);
    setServiceProgress(appt.serviceProgress || '');
    setOdometerReading(
      appt.odometerReading !== null ? String(appt.odometerReading) : '',
    );
    setLaborHours(appt.laborHours !== null ? String(appt.laborHours) : '');
    setInspectionNotes(appt.inspectionNotes || '');
    setDiagnosis(appt.diagnosis || '');
    setRepairNotes(appt.repairNotes || '');
  };

  useEffect(() => {
    loadData();
  }, [canEdit]);

  useEffect(() => { setServicePage(1); }, [serviceSearch]);
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(visibleServices.length / TABLE_PAGE_SIZE));
    if (servicePage > lastPage) setServicePage(lastPage);
  }, [servicePage, visibleServices.length]);

  const selectedParts = selected?.appointmentItems ?? [];
  const pageParts = selectedParts.slice((partPage - 1) * TABLE_PAGE_SIZE, partPage * TABLE_PAGE_SIZE);
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(selectedParts.length / TABLE_PAGE_SIZE));
    if (partPage > lastPage) setPartPage(lastPage);
  }, [partPage, selectedParts.length]);

  const handleStartIntake = async (appt: Appointment) => {
    if (!confirmAction(`start service intake for appointment #${appt.appointmentId}`)) return;
    setError('');
    setMessage('');
    try {
      const updated = await vehicleServicesApi.start({
        appointmentId: appt.appointmentId,
        serviceProgress: 'VEHICLE_RECEIVED',
        odometerReading: appt.vehicle?.currentMileage,
      });
      setMessage(`Started vehicle service intake for #${appt.appointmentId}.`);
      syncSelected(updated);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!confirmAction(`save service updates for appointment #${selected.appointmentId}`)) return;
    setError('');
    setMessage('');
    try {
      const updated = await vehicleServicesApi.update(selected.appointmentId, {
        serviceProgress:
          serviceProgress && serviceProgress !== selected.serviceProgress
            ? serviceProgress
            : undefined,
        odometerReading: odometerReading ? Number(odometerReading) : undefined,
        laborHours: laborHours ? Number(laborHours) : undefined,
        inspectionNotes: inspectionNotes || undefined,
        diagnosis: diagnosis || undefined,
        repairNotes: repairNotes || undefined,
      });
      setMessage(`Updated service record #${selected.appointmentId}.`);
      syncSelected(updated);
      await loadData();
      setSelected(null);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleAddPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !partItemId) return;
    if (!confirmAction('record this part and update inventory stock')) return;
    setError('');
    setMessage('');
    try {
      await vehicleServicesApi.addItem(selected.appointmentId, {
        itemId: Number(partItemId),
        quantityUsed: Number(partQty),
      });
      setPartItemId('');
      setPartQty(1);
      setMessage('Part recorded and stock updated.');
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleRemovePart = async (itemId: number) => {
    if (!selected) return;
    if (!window.confirm('Remove this part and return quantity to stock?')) return;
    setError('');
    try {
      await vehicleServicesApi.removeItem(selected.appointmentId, itemId);
      setMessage('Part removed and returned to inventory.');
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleGenerateInvoice = async (appointment: Appointment) => {
    if (!confirmAction(`generate an invoice for appointment #${appointment.appointmentId}`)) return;
    setError('');
    setMessage('');
    try {
      await billingApi.createInvoice({ appointmentId: appointment.appointmentId });
      setMessage(`Invoice generated for Appointment #${appointment.appointmentId}.`);
      navigate('/billing');
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleUpdatePart = async (itemId: number) => {
    if (!selected) return;
    const quantityUsed = Number(editingPartQty);
    if (!Number.isFinite(quantityUsed) || quantityUsed <= 0) {
      setError('Part quantity must be greater than zero.');
      return;
    }
    if (!confirmAction('save this part quantity and adjust inventory stock')) return;
    setError('');
    setMessage('');
    try {
      await vehicleServicesApi.updateItem(selected.appointmentId, itemId, { quantityUsed });
      setMessage('Part quantity updated and stock adjusted.');
      setEditingPartId(null);
      setEditingPartQty('');
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>
            {user?.role === 'CUSTOMER'
              ? 'Vehicle Service Progress & History'
              : 'Vehicle Service Management'}
          </h2>
          <p className="page-subtitle">
            Track inspection, diagnosis, repair notes, labor hours, and parts used
          </p>
        </div>
      </div>

      <PageNotificationAlert section="vehicleServices" />

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3 className="card-title">Service Records</h3>
        {canEdit && (
          <div className="service-record-search-bar">
            <label className="reservation-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={serviceSearch}
                onChange={(event) => setServiceSearch(event.target.value)}
                placeholder="Search service records"
                aria-label="Search service records"
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary vehicle-refresh-button"
              onClick={() => void loadData()}
              disabled={loading}
              aria-label="Refresh service records"
              title="Refresh service records"
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {loading ? (
          <p>Loading service records...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Vehicle</th>
                  <th>Service</th>
                  <th>Technician</th>
                  <th>Reservation</th>
                  <th>Service Workflow</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {services.length === 0 ? (
                  <tr>
                    <td colSpan={7}>No service appointments found.</td>
                  </tr>
                ) : visibleServices.length === 0 ? (
                  <tr>
                    <td colSpan={7}>No service records match your search.</td>
                  </tr>
                ) : (
                  pageServices.map((s) => (
                    <tr key={s.appointmentId}>
                      <td>#{s.appointmentId}</td>
                      <td>
                        <strong>{s.vehicle?.plateNumber}</strong>{' '}
                        {s.vehicle?.make} {s.vehicle?.model}
                      </td>
                      <td>{s.serviceNameSnapshot ?? s.serviceType?.serviceName}</td>
                      <td>{s.technician?.user?.fullName || 'Unassigned'}</td>
                      <td>
                        <StatusBadge status={s.status} />
                      </td>
                      <td>
                        <StatusBadge status={s.serviceProgress} />
                      </td>
                      <td>
                        <div className="actions-row">
                          {canEdit && s.serviceProgress === null && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleStartIntake(s)}
                            >
                              Start Intake
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => syncSelected(s)}
                          >
                            {canEdit && s.serviceProgress !== 'COMPLETED' ? 'Manage' : 'View Details'}
                          </button>
                          {user?.role === 'WORKSHOP_MANAGER' &&
                            (s.status === 'COMPLETED' || s.serviceProgress === 'COMPLETED' || s.serviceProgress === 'RELEASED') && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => s.invoice ? navigate('/billing') : void handleGenerateInvoice(s)}
                              >
                                {s.invoice ? 'Billing' : 'Generate Invoice'}
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        <TablePagination page={servicePage} totalItems={visibleServices.length} onPageChange={setServicePage} disabled={loading} />
      </div>

      {selected && (
        <div
          className="modal-backdrop service-editor-backdrop vehicle-service-modal-backdrop"
          onClick={() => setSelected(null)}
        >
        <section
          className="modal-panel service-edit-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vehicle-service-details-title"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="page-header">
            <h3 id="vehicle-service-details-title" className="card-title" style={{ margin: 0 }}>
              Service Details — Appointment #{selected.appointmentId} (
              {selected.vehicle?.plateNumber})
            </h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>

          {canEdit &&
          selected.serviceProgress !== 'RELEASED' &&
          selected.serviceProgress !== 'COMPLETED' ? (
            <form onSubmit={handleSaveService}>
              <div className="form-grid">
                <div className="form-group">
                  <label>
                    Service Stage (Current: {selected.serviceProgress || 'Not started'})
                  </label>
                  <select
                    value={serviceProgress}
                    onChange={(e) =>
                      setServiceProgress(e.target.value as ServiceProgress)
                    }
                  >
                    <option value={selected.serviceProgress || ''}>
                      Keep Current ({selected.serviceProgress || 'None'})
                    </option>
                    {(
                      NEXT_STAGE_OPTIONS[selected.serviceProgress || 'NONE'] || []
                    ).map((opt) => (
                      <option key={opt} value={opt}>
                        Advance to: {opt.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Odometer Reading (km)</label>
                  <input
                    type="number"
                    min={0}
                    value={odometerReading}
                    onChange={(e) => setOdometerReading(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Labor Hours</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    value={laborHours}
                    onChange={(e) => setLaborHours(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Inspection Notes</label>
                <textarea
                  rows={2}
                  value={inspectionNotes}
                  onChange={(e) => setInspectionNotes(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Diagnosis</label>
                <textarea
                  rows={2}
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Repair Notes</label>
                <textarea
                  rows={2}
                  value={repairNotes}
                  onChange={(e) => setRepairNotes(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Save Service Update
              </button>
            </form>
          ) : (
            <div style={{ fontSize: 14 }}>
              <p>
                <strong>Progress:</strong>{' '}
                <StatusBadge status={selected.serviceProgress} />
              </p>
              <p>
                <strong>Odometer:</strong>{' '}
                {selected.odometerReading?.toLocaleString() ?? 'N/A'} km |{' '}
                <strong>Labor Hours:</strong> {selected.laborHours ?? 'N/A'}
              </p>
              <p>
                <strong>Inspection:</strong> {selected.inspectionNotes || '—'}
              </p>
              <p>
                <strong>Diagnosis:</strong> {selected.diagnosis || '—'}
              </p>
              <p>
                <strong>Repair Notes:</strong> {selected.repairNotes || '—'}
              </p>
            </div>
          )}

          <hr style={{ border: 0, borderTop: '1px solid #e2e8f0', margin: '18px 0' }} />
          <h4>Parts Used</h4>
          {selectedParts.length > 0 ? (
            <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Part</th>
                  <th>Qty</th>
                  <th>Unit Cost</th>
                  <th>Subtotal</th>
                  {canEdit && !selected.invoice && selected.serviceProgress !== 'RELEASED' && selected.serviceProgress !== 'COMPLETED' && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {pageParts.map((pi) => (
                  <tr key={`${pi.appointmentId}-${pi.itemId}`}>
                    <td>{pi.inventoryItem?.sku}</td>
                    <td>{pi.inventoryItem?.itemName}</td>
                    <td>
                      {editingPartId === pi.itemId ? (
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          required
                          aria-label={`Quantity used for ${pi.inventoryItem?.itemName ?? 'part'}`}
                          style={{ width: 100 }}
                          value={editingPartQty}
                          onChange={(event) => setEditingPartQty(event.target.value)}
                        />
                      ) : pi.quantityUsed}
                    </td>
                    <td>₱{Number(pi.unitCostAtUse).toLocaleString()}</td>
                    <td>
                      ₱{(Number(pi.quantityUsed) * Number(pi.unitCostAtUse)).toLocaleString()}
                    </td>
                    {canEdit && !selected.invoice && selected.serviceProgress !== 'RELEASED' && selected.serviceProgress !== 'COMPLETED' && (
                      <td>
                        {editingPartId === pi.itemId ? (
                          <div className="actions-row">
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleUpdatePart(pi.itemId)}>Save</button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setEditingPartId(null); setEditingPartQty(''); }}>Cancel</button>
                          </div>
                        ) : (
                          <div className="actions-row">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => { setEditingPartId(pi.itemId); setEditingPartQty(String(pi.quantityUsed)); }}
                              aria-label={`Edit ${pi.inventoryItem?.itemName ?? 'part'} quantity`}
                              title="Edit part quantity"
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleRemovePart(pi.itemId)}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ) : (
            <p style={{ fontSize: 13, color: '#64748b' }}>No parts recorded.</p>
          )}
          <TablePagination page={partPage} totalItems={selectedParts.length} onPageChange={setPartPage} disabled={loading} />

          {canEdit &&
            selected.serviceProgress !== 'RELEASED' &&
            selected.serviceProgress !== 'COMPLETED' &&
            !selected.invoice && (
              <form
                onSubmit={handleAddPart}
                style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}
              >
                <select
                  required
                  style={{ maxWidth: 320 }}
                  value={partItemId}
                  onChange={(e) => setPartItemId(e.target.value)}
                >
                  <option value="">Select inventory item...</option>
                  {inventory.map((item) => (
                    <option key={item.itemId} value={item.itemId}>
                      {item.sku} — {item.itemName} (Stock: {item.quantityInStock}{' '}
                      {item.unitOfMeasure})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  style={{ maxWidth: 110 }}
                  value={partQty}
                  onChange={(e) => setPartQty(Number(e.target.value))}
                />
                <button type="submit" className="btn btn-secondary">
                  Add Part Used
                </button>
              </form>
            )}
        </section>
        </div>
      )}
    </div>
  );
};
