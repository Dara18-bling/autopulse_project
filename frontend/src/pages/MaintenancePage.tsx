import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Filter, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { maintenanceApi, serviceTypesApi, vehiclesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { PageNotificationAlert } from '../components/PageNotificationAlert';
import { confirmAction } from '../utils/confirmAction';
import { useAuth } from '../context/AuthContext';
import { MaintenanceReminder, ReminderType, ServiceType, Vehicle } from '../types';

type ReminderSort = 'DATE_ADDED' | 'TYPE' | 'VEHICLE';

export const MaintenancePage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'TECHNICIAN' || user?.role === 'WORKSHOP_MANAGER';
  const [reminders, setReminders] = useState<MaintenanceReminder[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completingReminderId, setCompletingReminderId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<ReminderSort>('DATE_ADDED');
  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<MaintenanceReminder | null>(null);

  const [vehicleId, setVehicleId] = useState('');
  const [serviceTypeId, setServiceTypeId] = useState('');
  const [reminderType, setReminderType] = useState<ReminderType>('DATE_AND_MILEAGE');
  const [dueDate, setDueDate] = useState('');
  const [dueMileage, setDueMileage] = useState('');
  const [notes, setNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [remRes, vehRes, svcRes] = await Promise.all([
        maintenanceApi.list({ limit: 100 }),
        vehiclesApi.list({ limit: 100 }),
        serviceTypesApi.list({ limit: 100 }),
      ]);
      setReminders(remRes.data);
      setVehicles(vehRes.data);
      setServices(svcRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadAll(); }, []);

  const resetForm = () => {
    setVehicleId('');
    setServiceTypeId('');
    setReminderType('DATE_AND_MILEAGE');
    setDueDate('');
    setDueMileage('');
    setNotes('');
  };

  const openCreateModal = () => {
    setEditingReminder(null);
    resetForm();
    setError('');
    setIsModalOpen(true);
  };

  const openEditModal = (reminder: MaintenanceReminder) => {
    setEditingReminder(reminder);
    setReminderType(reminder.reminderType);
    setDueDate(reminder.dueDate?.slice(0, 10) ?? '');
    setDueMileage(reminder.dueMileage === null ? '' : String(reminder.dueMileage));
    setNotes(reminder.notes ?? '');
    setError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
    setEditingReminder(null);
    resetForm();
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!confirmAction(editingReminder ? 'save changes to this maintenance reminder' : 'create this maintenance reminder')) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      if (editingReminder) {
        await maintenanceApi.update(editingReminder.reminderId, {
          reminderType,
          dueDate: dueDate || null,
          dueMileage: dueMileage === '' ? null : Number(dueMileage),
          notes,
        });
        setMessage('Maintenance reminder updated.');
      } else {
        await maintenanceApi.create({
          vehicleId: Number(vehicleId),
          serviceTypeId: Number(serviceTypeId),
          reminderType,
          dueDate: dueDate || undefined,
          dueMileage: dueMileage === '' ? undefined : Number(dueMileage),
          notes: notes || undefined,
        });
        setMessage('Maintenance reminder created.');
      }
      setIsModalOpen(false);
      setEditingReminder(null);
      resetForm();
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (reminder: MaintenanceReminder) => {
    if (!window.confirm(`Delete the maintenance reminder for ${reminder.vehicle?.plateNumber ?? 'this vehicle'}?`)) return;
    setError('');
    setMessage('');
    try {
      await maintenanceApi.remove(reminder.reminderId);
      setMessage('Maintenance reminder deleted.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleMarkComplete = async (reminder: MaintenanceReminder) => {
    if (!confirmAction(`mark the reminder for ${reminder.vehicle?.plateNumber ?? 'this vehicle'} as complete`)) return;
    setError('');
    setMessage('');
    setCompletingReminderId(reminder.reminderId);
    try {
      await maintenanceApi.update(reminder.reminderId, { status: 'COMPLETED' });
      setMessage('Maintenance reminder marked as complete.');
      await loadAll();
      window.dispatchEvent(new Event('autopulse:notification-refresh'));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setCompletingReminderId(null);
    }
  };

  const visibleReminders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reminders
      .filter((reminder) => !query || [
        reminder.vehicle?.plateNumber,
        reminder.vehicle?.make,
        reminder.vehicle?.model,
        reminder.serviceType?.serviceName,
        reminder.reminderType,
        reminder.status,
        reminder.dueDate,
        reminder.dueMileage,
        reminder.notes,
      ].some((value) => String(value ?? '').toLowerCase().includes(query)))
      .sort((first, second) => {
        if (sort === 'TYPE') return first.reminderType.localeCompare(second.reminderType);
        if (sort === 'VEHICLE') return (first.vehicle?.plateNumber ?? '').localeCompare(second.vehicle?.plateNumber ?? '');
        return new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime();
      });
  }, [reminders, search, sort]);

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(visibleReminders.length / pageSize));
  const pageReminders = visibleReminders.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => { setPage(1); }, [search, sort]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Vehicle Maintenance &amp; Reminders</h2>
          <p className="page-subtitle">Manage vehicle maintenance reminders</p>
        </div>
      </div>

      <PageNotificationAlert section="maintenance" />

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <div className="page-header" style={{ marginBottom: 14 }}>
          <h3 className="card-title" style={{ margin: 0 }}>Maintenance Reminders</h3>
          {isStaff && <button type="button" className="btn btn-primary" onClick={openCreateModal}><Plus size={16} /> Add Reminder</button>}
        </div>
        {isStaff && <div className="inventory-search-controls">
          <label className="reservation-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search maintenance reminders" aria-label="Search maintenance reminders" /></label>
          <div className="reservation-filter-control">
            <button type="button" className="btn btn-secondary reservation-filter-button" aria-expanded={isFilterOpen} onClick={() => setIsFilterOpen((open) => !open)}><Filter size={15} /> Filter <ChevronDown size={15} /></button>
            {isFilterOpen && <div className="reservation-filter-menu" role="group" aria-label="Sort maintenance reminders">{([['DATE_ADDED', 'Date Added'], ['TYPE', 'Type'], ['VEHICLE', 'Vehicle']] as const).map(([value, label]) => <button type="button" key={value} className={sort === value ? 'active' : ''} aria-pressed={sort === value} onClick={() => { setSort(value); setIsFilterOpen(false); }}>{label}</button>)}</div>}
          </div>
        </div>}

        {loading ? <p>Loading reminders...</p> : <>
          <div className="table-wrap maintenance-table-wrap">
            <table className={`maintenance-table${isStaff ? ' has-actions' : ''}`}>
              <thead><tr><th>Vehicle</th><th>Service</th><th>Type</th><th>Due Target</th><th>Status</th>{isStaff && <th>Actions</th>}</tr></thead>
              <tbody>
                {pageReminders.length === 0 ? <tr><td colSpan={isStaff ? 6 : 5}>{reminders.length === 0 ? 'No maintenance reminders found.' : 'No reminders match your search.'}</td></tr> : pageReminders.map((reminder) => (
                  <tr key={reminder.reminderId}>
                    <td><strong>{reminder.vehicle?.plateNumber ?? '—'}</strong><div style={{ fontSize: 12, color: '#64748b' }}>Current: {reminder.vehicle?.currentMileage?.toLocaleString() ?? '—'} km</div></td>
                    <td>{reminder.serviceType?.serviceName ?? '—'}{reminder.notes && <div style={{ fontSize: 12, color: '#64748b' }}>{reminder.notes}</div>}</td>
                    <td>{reminder.reminderType.replace(/_/g, ' ')}</td>
                    <td>{reminder.dueMileage !== null ? `${reminder.dueMileage.toLocaleString()} km` : '—'} {reminder.dueDate ? `/ ${reminder.dueDate.slice(0, 10)}` : ''}{reminder.isDue && <div><span className="badge badge-red">DUE NOW</span></div>}</td>
                    <td><StatusBadge status={reminder.status} /></td>
                    {isStaff && <td><div className="service-action-buttons">
                      {(reminder.status === 'PENDING' || reminder.status === 'SENT') && <button type="button" className="btn btn-primary btn-sm service-icon-button" onClick={() => void handleMarkComplete(reminder)} disabled={completingReminderId === reminder.reminderId} aria-label={`Mark reminder for ${reminder.vehicle?.plateNumber ?? 'vehicle'} complete`} title="Mark as complete"><Check size={15} /></button>}
                      <button type="button" className="btn btn-secondary btn-sm service-icon-button" onClick={() => openEditModal(reminder)} aria-label={`Edit reminder for ${reminder.vehicle?.plateNumber ?? 'vehicle'}`} title="Edit reminder"><Pencil size={15} /></button>
                      <button type="button" className="btn btn-danger btn-sm service-icon-button" onClick={() => void handleDelete(reminder)} aria-label={`Delete reminder for ${reminder.vehicle?.plateNumber ?? 'vehicle'}`} title="Delete reminder"><Trash2 size={15} /></button>
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions-row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
            <button type="button" className="btn btn-secondary btn-sm" disabled={loading || page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
            <span aria-live="polite">Page {page} of {totalPages}</span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={loading || page >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</button>
          </div>
        </>}
      </div>

      {isStaff && isModalOpen && <div className="modal-backdrop service-editor-backdrop" onClick={closeModal}>
        <section className="modal-panel service-edit-modal" role="dialog" aria-modal="true" aria-labelledby="maintenance-reminder-title" onClick={(event) => event.stopPropagation()}>
          <div className="service-editor-heading"><h3 id="maintenance-reminder-title">{editingReminder ? 'Edit Maintenance Reminder' : 'Create Maintenance Reminder'}</h3><button type="button" className="btn btn-secondary btn-sm" aria-label="Close reminder form" onClick={closeModal} disabled={saving}><X size={16} /></button></div>
          <form onSubmit={(event) => void handleSave(event)}>
            <div className="form-grid">
              <div className="form-group"><label htmlFor="reminder-vehicle">Vehicle</label><select id="reminder-vehicle" required value={editingReminder ? String(editingReminder.vehicleId) : vehicleId} disabled={Boolean(editingReminder)} onChange={(event) => setVehicleId(event.target.value)}><option value="">Select vehicle...</option>{vehicles.map((vehicle) => <option key={vehicle.vehicleId} value={vehicle.vehicleId}>{vehicle.plateNumber} ({vehicle.currentMileage.toLocaleString()} km)</option>)}</select></div>
              <div className="form-group"><label htmlFor="reminder-service">Service Type</label><select id="reminder-service" required value={editingReminder ? String(editingReminder.serviceTypeId) : serviceTypeId} disabled={Boolean(editingReminder)} onChange={(event) => setServiceTypeId(event.target.value)}><option value="">Select service...</option>{services.map((service) => <option key={service.serviceTypeId} value={service.serviceTypeId}>{service.serviceName}</option>)}</select></div>
              <div className="form-group"><label htmlFor="reminder-type">Reminder Type</label><select id="reminder-type" value={reminderType} onChange={(event) => setReminderType(event.target.value as ReminderType)}><option value="DATE_AND_MILEAGE">Date &amp; Mileage</option><option value="MILEAGE">Mileage Only</option><option value="DATE">Date Only</option></select></div>
              <div className="form-group"><label htmlFor="reminder-date">Due Date</label><input id="reminder-date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></div>
              <div className="form-group"><label htmlFor="reminder-mileage">Due Mileage</label><input id="reminder-mileage" type="number" min={0} value={dueMileage} onChange={(event) => setDueMileage(event.target.value)} /></div>
              <div className="form-group"><label htmlFor="reminder-notes">Notes</label><input id="reminder-notes" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
            </div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <div className="service-editor-actions"><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : editingReminder ? 'Save Changes' : 'Add Reminder'}</button><button type="button" className="btn btn-secondary" onClick={closeModal} disabled={saving}>Cancel</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
};
