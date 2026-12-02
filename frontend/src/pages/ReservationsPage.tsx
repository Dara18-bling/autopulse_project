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
import { BusySchedule, formatCalendarDate, ScheduleCalendar } from '../components/ScheduleCalendar';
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
  const [selectedDate, setSelectedDate] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [schedule, setSchedule] = useState<BusySchedule[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleRefresh, setScheduleRefresh] = useState(0);
  const [daySlots, setDaySlots] = useState<Array<{
    scheduledStart: string;
    scheduledEnd: string;
    available: boolean;
    reason: 'AVAILABLE' | 'BOOKED' | 'OUTSIDE_HOURS';
  }>>([]);
  const [daySlotsLoading, setDaySlotsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [technicianId, setTechnicianId] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  const today = new Date();
  const todayKey = formatCalendarDate(today);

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

  useEffect(() => {
    if (isManager) return;
    let active = true;
    const from = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const to = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
    setScheduleLoading(true);
    appointmentsApi
      .getSchedule({ from: from.toISOString(), to: to.toISOString() })
      .then((items) => {
        if (active) setSchedule(items);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setScheduleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [calendarMonth, isManager, scheduleRefresh]);

  useEffect(() => {
    if (isManager || !selectedDate || !serviceTypeId || !vehicleId) {
      setDaySlots([]);
      setDaySlotsLoading(false);
      return;
    }
    let active = true;
    setDaySlotsLoading(true);
    appointmentsApi
      .getDaySlots({
        date: selectedDate,
        serviceTypeId: Number(serviceTypeId),
        vehicleId: Number(vehicleId),
      })
      .then((slots) => {
        if (active) setDaySlots(slots);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setDaySlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isManager, selectedDate, serviceTypeId, vehicleId, scheduleRefresh]);

  useEffect(() => {
    if (isManager) return;
    const timer = window.setInterval(
      () => setScheduleRefresh((revision) => revision + 1),
      60_000,
    );
    return () => window.clearInterval(timer);
  }, [isManager]);

  const selectedVehicle = vehicles.find(
    (vehicle) => String(vehicle.vehicleId) === vehicleId,
  );
  const selectedService = services.find(
    (service) => String(service.serviceTypeId) === serviceTypeId,
  );

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setMessage('');
    if (!scheduledStart) {
      setError('Choose an open date and time before submitting your reservation.');
      return;
    }
    if (!isManager && (daySlotsLoading || scheduleLoading)) {
      setError('Availability is still loading. Please wait and choose a slot.');
      return;
    }
    const selectedSlot = daySlots.find((slot) => slot.scheduledStart === scheduledStart);
    if (!isManager && !selectedSlot?.available) {
      setError('This appointment slot is no longer available. Please select another available time.');
      setScheduledStart('');
      return;
    }
    setSubmitting(true);
    try {
      await appointmentsApi.create({
        vehicleId: Number(vehicleId),
        serviceTypeId: Number(serviceTypeId),
        scheduledStart: new Date(scheduledStart).toISOString(),
        technicianId: isManager && technicianId ? Number(technicianId) : undefined,
        customerNotes: customerNotes || undefined,
      });
      setCustomerNotes('');
      setScheduledStart('');
      setMessage('Reservation submitted successfully.');
      if (!isManager) setScheduleRefresh((revision) => revision + 1);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
      if (!isManager) setScheduleRefresh((revision) => revision + 1);
    } finally {
      setSubmitting(false);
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
      setScheduleRefresh((revision) => revision + 1);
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
      setScheduleRefresh((revision) => revision + 1);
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
            {isManager
              ? 'Schedule vehicle appointments and manage technician assignments'
              : 'Choose a slot from the live workshop schedule'}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3 className="card-title">Make Reservation</h3>
        <form onSubmit={handleBook}>
          <div className={`form-grid${isManager ? '' : ' reservation-booking-grid'}`}>
            <div className="reservation-selection-fields">
            <div className="form-group">
              <label>Vehicle</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  setScheduledStart('');
                }}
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
                onChange={(e) => {
                  setServiceTypeId(e.target.value);
                  setScheduledStart('');
                }}
              >
                <option value="">Select service...</option>
                {services.map((s) => (
                  <option key={s.serviceTypeId} value={s.serviceTypeId}>
                    {s.serviceName} ({s.estimatedDuration}m — ₱{s.basePrice})
                  </option>
                ))}
              </select>
            </div>
            {!isManager && selectedDate && (
              <div className="reservation-time-selection" key={selectedDate} aria-live="polite">
                <span className="form-label">
                  Open slots for {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(undefined, {
                    month: 'long', day: 'numeric', year: 'numeric',
                  })}
                </span>
                {!vehicleId || !serviceTypeId ? (
                  <p>Select a vehicle and service to see available times.</p>
                ) : daySlotsLoading ? (
                  <div className="reservation-slots-loading" role="status" aria-label="Loading available times">
                    <span /><span /><span /><span />
                  </div>
                ) : daySlots.length === 0 ? (
                  <p>No appointment times fit this service on this date.</p>
                ) : (
                  <div className="reservation-time-grid">
                    {daySlots.map((slot) => {
                      const slotStart = new Date(slot.scheduledStart);
                      const selected = scheduledStart === slot.scheduledStart;
                      return (
                        <button
                          type="button"
                          key={slot.scheduledStart}
                          className={`reservation-time-slot${selected ? ' is-selected' : ''}`}
                          disabled={!slot.available}
                          aria-pressed={selected}
                          onClick={() => setScheduledStart(slot.scheduledStart)}
                          title={slot.available ? 'Select time' : slot.reason === 'OUTSIDE_HOURS' ? 'Outside technician working hours' : 'No technician capacity is available'}
                        >
                          {slotStart.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                          {!slot.available && <span>{slot.reason === 'OUTSIDE_HOURS' ? 'Unavailable' : 'Booked'}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            </div>
            {isManager ? (
              <div className="form-group">
                <label>Appointment Date & Time</label>
                <input
                  type="datetime-local"
                  required
                  min={new Date().toISOString().slice(0, 16)}
                  value={scheduledStart}
                  onChange={(e) => setScheduledStart(e.target.value)}
                />
              </div>
            ) : (
              <div className="reservation-schedule-field">
                <span className="form-label">Choose a date</span>
                {scheduleLoading && <p className="schedule-calendar__loading">Loading current schedule...</p>}
                <ScheduleCalendar
                  month={calendarMonth}
                  selectedDate={selectedDate}
                  minDate={todayKey}
                  schedule={schedule}
                  onMonthChange={(month) => {
                    setCalendarMonth(month);
                    setSelectedDate('');
                    setScheduledStart('');
                    setDaySlots([]);
                    setDaySlotsLoading(false);
                  }}
                  onSelectDate={(date) => {
                    setSelectedDate(date);
                    setScheduledStart('');
                    setDaySlots([]);
                    setDaySlotsLoading(Boolean(vehicleId && serviceTypeId));
                  }}
                />
              </div>
            )}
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
          {!isManager && scheduledStart && selectedVehicle && selectedService && (
            <section className="reservation-summary" aria-live="polite">
              <h4>Review your reservation</h4>
              <dl>
                <div><dt>Vehicle</dt><dd>{selectedVehicle.make} {selectedVehicle.model} · {selectedVehicle.plateNumber}</dd></div>
                <div><dt>Service</dt><dd>{selectedService.serviceName}</dd></div>
                <div><dt>Date</dt><dd>{new Date(scheduledStart).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</dd></div>
                <div><dt>Time</dt><dd>{new Date(scheduledStart).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} – {new Date(new Date(scheduledStart).getTime() + selectedService.estimatedDuration * 60_000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} ({selectedService.estimatedDuration} min)</dd></div>
                <div><dt>Service price</dt><dd>₱{Number(selectedService.basePrice).toLocaleString()}</dd></div>
              </dl>
            </section>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || (scheduleLoading && !isManager) || (daySlotsLoading && !isManager)}
          >
            {submitting ? 'Submitting...' : 'Submit Reservation'}
          </button>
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
                  {isManager && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {appointments.length === 0 ? (
                  <tr>
                    <td colSpan={isManager ? 7 : 6}>No reservations found.</td>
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
                      <td>{a.serviceNameSnapshot ?? a.serviceType?.serviceName}</td>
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
                        {!isManager &&
                          (a.status === 'PENDING' || a.status === 'CONFIRMED') &&
                          (a.serviceProgress === null ? (
                            <button
                              type="button"
                              className="reservation-inline-cancel"
                              onClick={() => handleStatusChange(a.appointmentId, 'CANCELLED')}
                            >
                              Cancel reservation
                            </button>
                          ) : (
                            <small className="reservation-cancel-note">
                              Cancellation unavailable after service begins.
                            </small>
                          ))}
                      </td>
                      {isManager && <td>
                        <div className="actions-row">
                          {a.status === 'PENDING' && a.serviceProgress === null && (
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
                          {(a.status === 'PENDING' || a.status === 'CONFIRMED') && a.serviceProgress === null && (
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
                      </td>}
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
