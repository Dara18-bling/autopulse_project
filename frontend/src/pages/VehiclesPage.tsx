import React, { useEffect, useState } from 'react';
import { History, RefreshCw, Search, Trash2 } from 'lucide-react';
import { maintenanceApi, vehiclesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { confirmAction } from '../utils/confirmAction';
import { StatusBadge } from '../components/StatusBadge';
import { TablePagination, TABLE_PAGE_SIZE } from '../components/TablePagination';
import { useAuth } from '../context/AuthContext';
import {
  OTHER_VEHICLE_OPTION,
  PHILIPPINE_VEHICLE_MAKES,
  PHILIPPINE_VEHICLE_MODELS,
} from '../data/philippineVehicles';
import { Appointment, MaintenanceReminder, Vehicle } from '../types';

export const VehiclesPage: React.FC = () => {
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [plateNumber, setPlateNumber] = useState('');
  const [plateLimitReached, setPlateLimitReached] = useState(false);
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [otherMake, setOtherMake] = useState('');
  const [otherModel, setOtherModel] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [chassisNumber, setChassisNumber] = useState('');
  const [currentMileage, setCurrentMileage] = useState(0);
  const [ownerUserId, setOwnerUserId] = useState('');

  const [historyData, setHistoryData] = useState<{
    vehicle: Vehicle;
    completedServices: Appointment[];
    reminders: MaintenanceReminder[];
  } | null>(null);

  const loadData = async (search = vehicleSearch) => {
    setLoading(true);
    try {
      const res = await vehiclesApi.list({ limit: 100, search: isManager ? search : undefined });
      setVehicles(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => loadData(vehicleSearch), 250);
    return () => window.clearTimeout(timer);
  }, [isManager, vehicleSearch]);

  const pageVehicles = vehicles.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);
  useEffect(() => { setPage(1); }, [vehicleSearch]);
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(vehicles.length / TABLE_PAGE_SIZE));
    if (page > lastPage) setPage(lastPage);
  }, [page, vehicles.length]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPlate = plateNumber.trim().toUpperCase();
    if (normalizedPlate.length < 7) {
      window.alert('Plate number is too short. Enter exactly 7 alphanumeric characters.');
      return;
    }
    if (normalizedPlate.length > 7) {
      window.alert('Plate number is too long. Enter exactly 7 alphanumeric characters.');
      return;
    }
    if (!/^[A-Z0-9]{7}$/.test(normalizedPlate)) {
      window.alert('Plate number can contain letters and numbers only.');
      return;
    }
    setError('');
    setMessage('');
    try {
      const resolvedMake = make === OTHER_VEHICLE_OPTION ? otherMake.trim() : make;
      const resolvedModel = model === OTHER_VEHICLE_OPTION ? otherModel.trim() : model;
      const makeIsListed = PHILIPPINE_VEHICLE_MAKES.includes(make);
      const modelIsListed = (PHILIPPINE_VEHICLE_MODELS[make] ?? []).includes(model);
      if (!makeIsListed || !resolvedMake) {
        setError('Choose a listed vehicle make or select Other and enter the make.');
        return;
      }
      if (!resolvedModel || (model !== OTHER_VEHICLE_OPTION && !modelIsListed)) {
        setError('Choose a model for the selected make or select Other and enter the model.');
        return;
      }
      if (resolvedMake.length > 60 || resolvedModel.length > 60) {
        setError('Vehicle make and model must each be 60 characters or fewer.');
        return;
      }
      if (!confirmAction('register this vehicle')) return;
      await vehiclesApi.create({
        ownerUserId: isManager && ownerUserId ? Number(ownerUserId) : undefined,
        plateNumber: plateNumber.trim().toUpperCase(),
        make: resolvedMake,
        model: resolvedModel,
        year: Number(year),
        chassisNumber: chassisNumber || undefined,
        currentMileage: Number(currentMileage),
      });
      setPlateNumber('');
      setPlateLimitReached(false);
      setMake('');
      setModel('');
      setOtherMake('');
      setOtherModel('');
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
    if (!confirmAction(`update the mileage for ${vehicle.plateNumber} to ${nextMileage.toLocaleString()} km`)) return;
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
            {isManager
              ? 'Browse registered vehicle information, ownership, mileage, and service records.'
              : 'Register vehicles, update odometer mileage, and inspect maintenance history'}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {!isManager && <div className="card">
        <h3 className="card-title">Register Vehicle</h3>
        <form onSubmit={handleCreate}>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="vehicle-plate-number">Plate Number</label>
              <input
                id="vehicle-plate-number"
                required
                inputMode="text"
                autoCapitalize="characters"
                aria-describedby="plate-number-help"
                value={plateNumber}
                onChange={(e) => {
                  const nextPlate = e.target.value.toUpperCase();
                  if (nextPlate.length > 7) {
                    setPlateLimitReached(true);
                    return;
                  }
                  setPlateNumber(nextPlate);
                  if (nextPlate.length < 7) setPlateLimitReached(false);
                }}
                placeholder="ABC1234"
              />
              <small id="plate-number-help">Enter exactly 7 letters or numbers.</small>
              {plateLimitReached && (
                <small role="status" aria-live="polite" style={{ color: '#b42318', display: 'block' }}>
                  Maximum of 7 characters reached.
                </small>
              )}
            </div>
            <div className="form-group">
              <label htmlFor="vehicle-make">Make</label>
              <input
                id="vehicle-make"
                required
                list="vehicle-make-options"
                autoComplete="off"
                aria-label="Search vehicle make"
                value={make}
                onChange={(e) => {
                  setMake(e.target.value);
                  setModel('');
                  setOtherMake('');
                  setOtherModel('');
                }}
              />
              <datalist id="vehicle-make-options">
                {PHILIPPINE_VEHICLE_MAKES.map((vehicleMake) => (
                  <option key={vehicleMake} value={vehicleMake} />
                ))}
              </datalist>
              {make === OTHER_VEHICLE_OPTION && (
                <input
                  required
                  aria-label="Other vehicle make"
                  value={otherMake}
                  onChange={(e) => setOtherMake(e.target.value)}
                  placeholder="Enter make"
                />
              )}
            </div>
            <div className="form-group">
              <label htmlFor="vehicle-model">Model</label>
              <input
                id="vehicle-model"
                required
                value={model}
                disabled={!make}
                list="vehicle-model-options"
                autoComplete="off"
                aria-label="Search vehicle model"
                onChange={(e) => {
                  setModel(e.target.value);
                  setOtherModel('');
                }}
                placeholder={make ? 'Search or select a model' : 'Select a make first'}
              />
              <datalist id="vehicle-model-options">
                <option value={OTHER_VEHICLE_OPTION} />
                {(PHILIPPINE_VEHICLE_MODELS[make] ?? []).map((vehicleModel) => (
                  <option key={vehicleModel} value={vehicleModel} />
                ))}
              </datalist>
              {model === OTHER_VEHICLE_OPTION && (
                <input
                  required
                  aria-label="Other vehicle model"
                  value={otherModel}
                  onChange={(e) => setOtherModel(e.target.value)}
                  placeholder="Enter model"
                />
              )}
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
      </div>}

      <div className="card">
        <h3 className="card-title">Registered Vehicles</h3>
        {isManager && <div className="service-record-search-bar">
          <label className="reservation-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search registered vehicles"
              placeholder="Search vehicles"
              value={vehicleSearch}
              onChange={(event) => setVehicleSearch(event.target.value)}
            />
          </label>
          <button type="button" className="btn btn-secondary vehicle-refresh-button" onClick={() => loadData(vehicleSearch)} disabled={loading} aria-label="Refresh vehicles" title="Refresh vehicles">
            <RefreshCw size={16} aria-hidden="true" />
          </button>
        </div>}
        {loading ? (
          <p>Loading vehicles...</p>
        ) : (
          <div className="table-wrap">
            <table className={isManager ? 'vehicle-management-table' : undefined}>
              <thead>
                <tr>
                  {isManager && <th className="vehicle-id-column">Vehicle ID</th>}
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
                    <td colSpan={isManager ? 7 : 5}>No vehicles found.</td>
                  </tr>
                ) : (
                  pageVehicles.map((v) => (
                    <tr key={v.vehicleId}>
                      {isManager && <td className="vehicle-id-column">#{v.vehicleId}</td>}
                      <td className={isManager ? 'vehicle-centered-column' : undefined}><strong>{v.plateNumber}</strong></td>
                      <td>
                        {v.make} {v.model}
                        {v.chassisNumber && (
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            VIN: {v.chassisNumber}
                          </div>
                        )}
                      </td>
                      <td className={isManager ? 'vehicle-centered-column' : undefined}>{v.year}</td>
                      <td className={isManager ? 'vehicle-centered-column' : undefined}>{v.currentMileage.toLocaleString()} km</td>
                      {isManager && <td className="vehicle-centered-column">{v.owner?.fullName || `#${v.ownerUserId}`}</td>}
                      <td className={isManager ? 'vehicle-actions-column' : undefined}>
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
                            className={`btn btn-secondary btn-sm${isManager ? ' service-icon-button' : ''}`}
                            onClick={() => openHistory(v.vehicleId)}
                            aria-label={isManager ? `View maintenance history for ${v.plateNumber}` : undefined}
                            title={isManager ? 'Maintenance history' : undefined}
                          >
                            {isManager ? <History size={15} /> : 'History'}
                          </button>
                          <button
                            type="button"
                            className={`btn btn-danger btn-sm${isManager ? ' service-icon-button' : ''}`}
                            onClick={() => handleDelete(v)}
                            aria-label={isManager ? `Delete vehicle ${v.plateNumber}` : undefined}
                            title={isManager ? 'Delete vehicle' : undefined}
                          >
                            {isManager ? <Trash2 size={15} /> : 'Delete'}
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
        <TablePagination page={page} totalItems={vehicles.length} onPageChange={setPage} disabled={loading} />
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
                    <strong>{s.serviceNameSnapshot ?? s.serviceType?.serviceName}</strong> —{' '}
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
