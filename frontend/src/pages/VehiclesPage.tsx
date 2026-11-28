import React, { useEffect, useState } from 'react';
import { maintenanceApi, usersApi, vehiclesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Appointment, MaintenanceReminder, UserAccount, Vehicle } from '../types';

export const VehiclesPage: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [customers, setCustomers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [plateNumber, setPlateNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [chassisNumber, setChassisNumber] = useState('');
  const [currentMileage, setCurrentMileage] = useState(0);
  const [ownerUserId, setOwnerUserId] = useState('');

  const [historyData, setHistoryData] = useState<{
    vehicle: Vehicle;
    completedServices: Appointment[];
    reminders: MaintenanceReminder[];
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await vehiclesApi.list({ limit: 50 });
      setVehicles(res.data);
      if (isManager) {
        const usersRes = await usersApi.list({ role: 'CUSTOMER', limit: 100 });
        setCustomers(usersRes.data);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isManager]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await vehiclesApi.create({
        ownerUserId: isManager && ownerUserId ? Number(ownerUserId) : undefined,
        plateNumber,
        make,
        model,
        year: Number(year),
        chassisNumber: chassisNumber || undefined,
        currentMileage: Number(currentMileage),
      });
      setPlateNumber('');
      setMake('');
      setModel('');
      setChassisNumber('');
      setCurrentMileage(0);
      setMessage('Vehicle registered successfully.');
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleUpdateMileage = async (vehicle: Vehicle) => {
    const nextStr = window.prompt(
      `Enter new mileage (km) for ${vehicle.plateNumber} (current: ${vehicle.currentMileage} km):`,
      String(vehicle.currentMileage),
    );
    if (nextStr === null) return;
    const nextMileage = Number(nextStr);
    if (Number.isNaN(nextMileage) || nextMileage < 0) {
      setError('Please enter a valid non-negative integer mileage.');
      return;
    }
    setError('');
    setMessage('');
    try {
      await vehiclesApi.update(vehicle.vehicleId, { currentMileage: nextMileage });
      setMessage(`Updated mileage for ${vehicle.plateNumber}.`);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDelete = async (vehicle: Vehicle) => {
    if (!window.confirm(`Delete vehicle ${vehicle.plateNumber}?`)) return;
    setError('');
    setMessage('');
    try {
      await vehiclesApi.remove(vehicle.vehicleId);
      setMessage(`Vehicle ${vehicle.plateNumber} deleted.`);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const openHistory = async (vehicleId: number) => {
    setError('');
    try {
      const data = await maintenanceApi.getVehicleHistory(vehicleId);
      setHistoryData(data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{isManager ? 'Vehicle Management' : 'My Vehicles'}</h2>
          <p className="page-subtitle">
            Register vehicles, update odometer mileage, and inspect maintenance history
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3 className="card-title">Register Vehicle</h3>
        <form onSubmit={handleCreate}>
          <div className="form-grid">
            {isManager && (
              <div className="form-group">
                <label>Owner (Customer)</label>
                <select
                  required
                  value={ownerUserId}
                  onChange={(e) => setOwnerUserId(e.target.value)}
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.userId} value={c.userId}>
                      {c.fullName} ({c.email})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Plate Number</label>
              <input
                required
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="ABC1234"
              />
            </div>
            <div className="form-group">
              <label>Make</label>
              <input
                required
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="Toyota"
              />
            </div>
            <div className="form-group">
              <label>Model</label>
              <input
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Vios"
              />
            </div>
            <div className="form-group">
              <label>Year</label>
              <input
                type="number"
                required
                min={1950}
                max={2100}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>VIN / Chassis Number</label>
              <input
                value={chassisNumber}
                onChange={(e) => setChassisNumber(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="form-group">
              <label>Current Mileage (km)</label>
              <input
                type="number"
                min={0}
                value={currentMileage}
                onChange={(e) => setCurrentMileage(Number(e.target.value))}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary">
            Add Vehicle
          </button>
        </form>
      </div>

      <div className="card">
        <h3 className="card-title">Registered Vehicles</h3>
        {loading ? (
          <p>Loading vehicles...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Plate</th>
                  <th>Vehicle</th>
                  <th>Year</th>
                  <th>Mileage</th>
                  {isManager && <th>Owner</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.length === 0 ? (
                  <tr>
                    <td colSpan={isManager ? 6 : 5}>No vehicles found.</td>
                  </tr>
                ) : (
                  vehicles.map((v) => (
                    <tr key={v.vehicleId}>
                      <td><strong>{v.plateNumber}</strong></td>
                      <td>
                        {v.make} {v.model}
                        {v.chassisNumber && (
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            VIN: {v.chassisNumber}
                          </div>
                        )}
                      </td>
                      <td>{v.year}</td>
                      <td>{v.currentMileage.toLocaleString()} km</td>
                      {isManager && <td>{v.owner?.fullName || `#${v.ownerUserId}`}</td>}
                      <td>
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleUpdateMileage(v)}
                          >
                            Update Mileage
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openHistory(v.vehicleId)}
                          >
                            History
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(v)}
                          >
                            Delete
                          </button>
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

      {historyData && (
        <div className="modal-backdrop" onClick={() => setHistoryData(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="page-header">
              <h3>
                Maintenance History: {historyData.vehicle.plateNumber} (
                {historyData.vehicle.make} {historyData.vehicle.model})
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setHistoryData(null)}
              >
                Close
              </button>
            </div>
            <h4>Completed Services ({historyData.completedServices.length})</h4>
            {historyData.completedServices.length === 0 ? (
              <p>No completed services recorded yet.</p>
            ) : (
              <ul>
                {historyData.completedServices.map((s) => (
                  <li key={s.appointmentId} style={{ marginBottom: 8 }}>
                    <strong>{s.serviceType?.serviceName}</strong> —{' '}
                    {s.dateCompleted
                      ? new Date(s.dateCompleted).toLocaleDateString()
                      : new Date(s.scheduledStart).toLocaleDateString()}{' '}
                    ({s.odometerReading?.toLocaleString() ?? 'N/A'} km)
                    {s.repairNotes && <div>Notes: {s.repairNotes}</div>}
                  </li>
                ))}
              </ul>
            )}
            <h4>Maintenance Reminders ({historyData.reminders.length})</h4>
            {historyData.reminders.length === 0 ? (
              <p>No reminders scheduled.</p>
            ) : (
              <ul>
                {historyData.reminders.map((r) => (
                  <li key={r.reminderId} style={{ marginBottom: 6 }}>
                    <strong>{r.serviceType?.serviceName}</strong>{' '}
                    <StatusBadge status={r.status} /> — Due:{' '}
                    {r.dueMileage ? `${r.dueMileage.toLocaleString()} km ` : ''}
                    {r.dueDate ? `on ${r.dueDate}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
