import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  appointmentsApi,
  serviceTypesApi,
  techniciansApi,
  vehiclesApi,
} from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import {
  Appointment,
  AppointmentStatus,
  ServiceType,
  Technician,
  Vehicle,
} from '../types';

export const ReservationsPage: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const prefillApplied = useRef(false);
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceType[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [vehicleId, setVehicleId] = useState('');
  const [serviceTypeId, setServiceTypeId] = useState('');
  const [scheduledStart, setScheduledStart] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [availabilityMsg, setAvailabilityMsg] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [apptRes, vehRes, svcRes, techRes] = await Promise.all([
        appointmentsApi.list({ limit: 50 }),
        vehiclesApi.list({ limit: 100 }),
        serviceTypesApi.list({ limit: 100 }),
        techniciansApi.list({ limit: 100 }),
      ]);
      setAppointments(apptRes.data);
      setVehicles(vehRes.data);
      setServices(svcRes.data);
      setTechnicians(techRes.data);

      const requestedServiceId = (location.state as { serviceTypeId?: number } | null)
        ?.serviceTypeId;
      if (
        !prefillApplied.current &&
        requestedServiceId &&
        svcRes.data.some((service) => service.serviceTypeId === requestedServiceId)
      ) {
        setServiceTypeId(String(requestedServiceId));
        prefillApplied.current = true;
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCheckAvailability = async () => {
    setError('');
    setAvailabilityMsg('');
    if (!serviceTypeId || !scheduledStart) {
      setError('Select a service type and date/time to check availability.');
      return;
    }
    try {
      const iso = new Date(scheduledStart).toISOString();
      const res = await appointmentsApi.checkAvailability({
        serviceTypeId: Number(serviceTypeId),
        scheduledStart: iso,
        technicianId: technicianId ? Number(technicianId) : undefined,
      });
      setAvailabilityMsg(
        res.available
          ? `Slot available (${res.estimatedDurationMinutes} mins). ${res.technicians.length} technician(s) free.`
          : 'Slot unavailable or technician has a conflicting booking.',
      );
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await appointmentsApi.create({
        vehicleId: Number(vehicleId),
        serviceTypeId: Number(serviceTypeId),
        scheduledStart: new Date(scheduledStart).toISOString(),
        technicianId: isManager && technicianId ? Number(technicianId) : undefined,
        customerNotes: customerNotes || undefined,
      });
      setCustomerNotes('');
      setAvailabilityMsg('');
      setMessage('Reservation submitted successfully.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleAssignTechnician = async (apptId: number, techIdStr: string) => {
    setError('');
    setMessage('');
    try {
      await appointmentsApi.update(apptId, {
        technicianId: techIdStr ? Number(techIdStr) : null,
      });
      setMessage(`Updated technician assignment for appointment #${apptId}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleStatusChange = async (
    apptId: number,
    status: AppointmentStatus,
  ) => {
    if (
      status === 'CANCELLED' &&
      !window.confirm(`Cancel appointment #${apptId}?`)
    ) {
      return;
    }
    setError('');
    setMessage('');
    try {
      await appointmentsApi.update(apptId, { status });
      setMessage(`Appointment #${apptId} marked ${status}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{isManager ? 'Reservation Management' : 'My Reservations'}</h2>
          <p className="page-subtitle">
            Schedule vehicle appointments, verify slot availability, and manage assignments
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      {availabilityMsg && <div className="alert alert-success">{availabilityMsg}</div>}

      <div className="card">
        <h3 className="card-title">Make Reservation</h3>
        <form onSubmit={handleBook}>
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
                    {v.plateNumber} — {v.make} {v.model}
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
                    {s.serviceName} ({s.estimatedDuration}m — ₱{s.basePrice})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Appointment Date & Time</label>
              <input
                type="datetime-local"
                required
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </div>
            {isManager && (
              <div className="form-group">
                <label>Assign Technician (Optional)</label>
                <select
                  value={technicianId}
                  onChange={(e) => setTechnicianId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {technicians.map((t) => (
                    <option key={t.technicianId} value={t.technicianId}>
                      {t.user?.fullName} ({t.specialization})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="form-group">
            <label>Customer Notes</label>
            <input
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              placeholder="Any symptoms or requests..."
            />
          </div>
          <div className="actions-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleCheckAvailability}
            >
              Check Availability
            </button>
            <button type="submit" className="btn btn-primary">
              Submit Reservation
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h3 className="card-title">Appointments</h3>
        {loading ? (
          <p>Loading appointments...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Vehicle</th>
                  <th>Service</th>
                  <th>Schedule</th>
                  <th>Technician</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {appointments.length === 0 ? (
                  <tr>
                    <td colSpan={7}>No reservations found.</td>
                  </tr>
                ) : (
                  appointments.map((a) => (
                    <tr key={a.appointmentId}>
                      <td>#{a.appointmentId}</td>
                      <td>
                        <strong>{a.vehicle?.plateNumber}</strong>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {a.customer?.fullName}
                        </div>
                      </td>
                      <td>{a.serviceType?.serviceName}</td>
                      <td>
                        {new Date(a.scheduledStart).toLocaleString()}
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          to {new Date(a.scheduledEnd).toLocaleTimeString()}
                        </div>
                      </td>
                      <td>
                        {isManager &&
                        a.status !== 'COMPLETED' &&
                        a.status !== 'CANCELLED' ? (
                          <select
                            value={a.technicianId ?? ''}
                            onChange={(e) =>
                              handleAssignTechnician(a.appointmentId, e.target.value)
                            }
                          >
                            <option value="">Unassigned</option>
                            {technicians.map((t) => (
                              <option key={t.technicianId} value={t.technicianId}>
                                {t.user?.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          a.technician?.user?.fullName || 'Unassigned'
                        )}
                      </td>
                      <td>
                        <StatusBadge status={a.status} />
                        {a.serviceProgress && (
                          <div style={{ marginTop: 4 }}>
                            <StatusBadge status={a.serviceProgress} />
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="actions-row">
                          {isManager && a.status === 'PENDING' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                handleStatusChange(a.appointmentId, 'CONFIRMED')
                              }
                            >
                              Confirm
                            </button>
                          )}
                          {(a.status === 'PENDING' || a.status === 'CONFIRMED') && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                handleStatusChange(a.appointmentId, 'CANCELLED')
                              }
                            >
                              Cancel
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
