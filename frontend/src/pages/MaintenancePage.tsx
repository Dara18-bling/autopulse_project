import React, { useEffect, useState } from 'react';
import { maintenanceApi, serviceTypesApi, vehiclesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import {
  MaintenanceReminder,
  ReminderStatus,
  ReminderType,
  ServiceType,
  Vehicle,
} from '../types';

export const MaintenancePage: React.FC = () => {
  const { user } = useAuth();
  const canManage = user?.role === 'WORKSHOP_MANAGER' || user?.role === 'TECHNICIAN';
  const [reminders, setReminders] = useState<MaintenanceReminder[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [vehicleId, setVehicleId] = useState('');
  const [serviceTypeId, setServiceTypeId] = useState('');
  const [reminderType, setReminderType] =
    useState<ReminderType>('DATE_AND_MILEAGE');
  const [dueDate, setDueDate] = useState('');
  const [dueMileage, setDueMileage] = useState('');
  const [notes, setNotes] = useState('');
  const [genVehicleId, setGenVehicleId] = useState('');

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

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await maintenanceApi.create({
        vehicleId: Number(vehicleId),
        serviceTypeId: Number(serviceTypeId),
        reminderType,
        dueDate: dueDate || undefined,
        dueMileage: dueMileage ? Number(dueMileage) : undefined,
        notes: notes || undefined,
      });
      setNotes('');
      setMessage('Maintenance reminder created.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleGenerate = async () => {
    if (!genVehicleId) {
      setError('Select a vehicle to calculate upcoming maintenance.');
      return;
    }
    setError('');
    setMessage('');
    try {
      const res = await maintenanceApi.generateForVehicle(Number(genVehicleId));
      setMessage(
        `Rule-based maintenance check completed: created ${res.createdCount} reminder(s).`,
      );
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleStatusUpdate = async (
    reminderId: number,
    status: ReminderStatus,
  ) => {
    setError('');
    setMessage('');
    try {
      await maintenanceApi.update(reminderId, { status });
      setMessage(`Reminder #${reminderId} marked ${status}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Vehicle Maintenance & Reminders</h2>
          <p className="page-subtitle">
            Rule-based maintenance schedule tracking by odometer mileage and service dates
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {canManage && (
        <>
          <div className="card">
            <h3 className="card-title">Calculate Upcoming Maintenance (Rule-Based)</h3>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select
                style={{ maxWidth: 340 }}
                value={genVehicleId}
                onChange={(e) => setGenVehicleId(e.target.value)}
              >
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.vehicleId} value={v.vehicleId}>
                    {v.plateNumber} — {v.make} {v.model} ({v.currentMileage.toLocaleString()} km)
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleGenerate}
              >
                Generate Due Reminders
              </button>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Create Maintenance Reminder</h3>
            <form onSubmit={handleCreate}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Vehicle</label>
                  <select
                    required
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                  >
                    <option value="">Select vehicle...</option>
                    {vehicles.map((v) => (
                      <option key={v.vehicleId} value={v.vehicleId}>
                        {v.plateNumber} ({v.currentMileage.toLocaleString()} km)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Service Type</label>
                  <select
                    required
                    value={serviceTypeId}
                    onChange={(e) => setServiceTypeId(e.target.value)}
                  >
                    <option value="">Select service...</option>
                    {services.map((s) => (
                      <option key={s.serviceTypeId} value={s.serviceTypeId}>
                        {s.serviceName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Reminder Type</label>
                  <select
                    value={reminderType}
                    onChange={(e) =>
                      setReminderType(e.target.value as ReminderType)
                    }
                  >
                    <option value="DATE_AND_MILEAGE">Date & Mileage</option>
                    <option value="MILEAGE">Mileage Only</option>
                    <option value="DATE">Date Only</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Due Date (Optional if interval set)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Due Mileage (Optional if interval set)</label>
                  <input
                    type="number"
                    min={0}
                    value={dueMileage}
                    onChange={(e) => setDueMileage(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-secondary">
                Create Reminder
              </button>
            </form>
          </div>
        </>
      )}

      <div className="card">
        <h3 className="card-title">Maintenance Reminders</h3>
        {loading ? (
          <p>Loading reminders...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Service</th>
                  <th>Type</th>
                  <th>Due Target</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reminders.length === 0 ? (
                  <tr>
                    <td colSpan={6}>No maintenance reminders found.</td>
                  </tr>
                ) : (
                  reminders.map((r) => (
                    <tr key={r.reminderId}>
                      <td>
                        <strong>{r.vehicle?.plateNumber}</strong>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          Current: {r.vehicle?.currentMileage.toLocaleString()} km
                        </div>
                      </td>
                      <td>
                        {r.serviceType?.serviceName}
                        {r.notes && (
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            {r.notes}
                          </div>
                        )}
                      </td>
                      <td>{r.reminderType.replace(/_/g, ' ')}</td>
                      <td>
                        {r.dueMileage
                          ? `${r.dueMileage.toLocaleString()} km`
                          : '—'}{' '}
                        {r.dueDate ? `/ ${r.dueDate}` : ''}
                        {r.isDue && (
                          <div>
                            <span className="badge badge-red">DUE NOW</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                      <td>
                        <div className="actions-row">
                          {canManage && r.status === 'PENDING' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleStatusUpdate(r.reminderId, 'SENT')}
                            >
                              Mark Sent
                            </button>
                          )}
                          {canManage &&
                            (r.status === 'PENDING' || r.status === 'SENT') && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() =>
                                  handleStatusUpdate(r.reminderId, 'COMPLETED')
                                }
                              >
                                Complete
                              </button>
                            )}
                          {(r.status === 'PENDING' || r.status === 'SENT') && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                handleStatusUpdate(r.reminderId, 'DISMISSED')
                              }
                            >
                              Dismiss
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
      </div>
    </div>
  );
};
