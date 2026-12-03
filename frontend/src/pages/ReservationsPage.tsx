import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown, Filter, RefreshCw, Search } from 'lucide-react';
import {
  appointmentsApi,
  serviceTypesApi,
  techniciansApi,
  vehiclesApi,
} from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { PageNotificationAlert } from '../components/PageNotificationAlert';
import { TablePagination, TABLE_PAGE_SIZE } from '../components/TablePagination';
import { confirmAction } from '../utils/confirmAction';
import { BusySchedule, formatCalendarDate, ScheduleCalendar } from '../components/ScheduleCalendar';
import { useAuth } from '../context/AuthContext';
import { acknowledgeManagerNotification } from '../utils/managerNotifications';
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
  const [noTechnicianNoticeId, setNoTechnicianNoticeId] = useState<number | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceType[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showBookingCard, setShowBookingCard] = useState(false);
  const [appointmentSearch, setAppointmentSearch] = useState('');
  const [appointmentsPage, setAppointmentsPage] = useState(1);
  const [appointmentStatusFilter, setAppointmentStatusFilter] = useState<
    'ALL' | 'PENDING' | 'CONFIRMED' | 'CANCELLED'
  >('ALL');
  const [isAppointmentFilterOpen, setIsAppointmentFilterOpen] = useState(false);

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
        appointmentsApi.list({ limit: 100 }),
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
  const appointmentsForDisplay = isManager
    ? appointments
    : [...appointments].sort(
        (first, second) =>
          new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime(),
      );
  const visibleAppointments = appointmentsForDisplay.filter((appointment) => {
    if (
      !isManager &&
      appointmentStatusFilter !== 'ALL' &&
      appointment.status !== appointmentStatusFilter
    ) {
      return false;
    }
    const searchText = appointmentSearch.trim().toLowerCase();
    if (!searchText) return true;
    const searchableValues = [
      appointment.appointmentId,
      appointment.vehicle?.plateNumber,
      appointment.vehicle?.make,
      appointment.vehicle?.model,
      appointment.serviceNameSnapshot,
      appointment.serviceType?.serviceName,
      appointment.status,
      new Date(appointment.scheduledStart).toLocaleString(),
    ];
    return searchableValues.some((value) =>
      String(value ?? '').toLowerCase().includes(searchText),
    );
  });
  const pageAppointments = visibleAppointments.slice(
    (appointmentsPage - 1) * TABLE_PAGE_SIZE,
    appointmentsPage * TABLE_PAGE_SIZE,
  );

  useEffect(() => { setAppointmentsPage(1); }, [appointmentSearch, appointmentStatusFilter]);
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(visibleAppointments.length / TABLE_PAGE_SIZE));
    if (appointmentsPage > lastPage) setAppointmentsPage(lastPage);
  }, [appointmentsPage, visibleAppointments.length]);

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
    if (!confirmAction('submit this reservation')) return;
    setSubmitting(true);
    try {
      const createdAppointment = await appointmentsApi.create({
        vehicleId: Number(vehicleId),
        serviceTypeId: Number(serviceTypeId),
        scheduledStart: new Date(scheduledStart).toISOString(),
        technicianId: isManager && technicianId ? Number(technicianId) : undefined,
        customerNotes: customerNotes || undefined,
      });
      if (isManager) {
        acknowledgeManagerNotification('reservation', createdAppointment.appointmentId);
      }
      setCustomerNotes('');
      setScheduledStart('');
      setMessage('Reservation submitted successfully.');
      if (!isManager) setShowBookingCard(false);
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
    const assignTarget = techIdStr
      ? technicians.find((technician) => technician.technicianId === Number(techIdStr))?.user?.fullName
      : undefined;
    if (!confirmAction(assignTarget
      ? `assign ${assignTarget} to appointment #${apptId}`
      : `remove the technician assignment from appointment #${apptId}`)) return;
    setError('');
    setMessage('');
    const selectedTechnicianId = techIdStr ? Number(techIdStr) : null;
    const selectedTechnician = technicians.find(
      (technician) => technician.technicianId === selectedTechnicianId,
    ) ?? null;
    const previousAppointment = appointments.find(
      (appointment) => appointment.appointmentId === apptId,
    );

    setAppointments((current) =>
      current.map((appointment) =>
        appointment.appointmentId === apptId
          ? {
              ...appointment,
              technicianId: selectedTechnicianId,
              technician: selectedTechnician,
            }
          : appointment,
      ),
    );

    try {
      await appointmentsApi.update(apptId, {
        technicianId: selectedTechnicianId,
      });
    } catch (err) {
      if (previousAppointment) {
        setAppointments((current) =>
          current.map((appointment) =>
            appointment.appointmentId === apptId &&
            appointment.technicianId === selectedTechnicianId
              ? previousAppointment
              : appointment,
          ),
        );
      }
      setError(extractApiError(err));
    }
  };

  const handleStatusChange = async (
    apptId: number,
    status: AppointmentStatus,
  ) => {
    if (status === 'CONFIRMED') {
      const appointment = appointments.find((item) => item.appointmentId === apptId);
      if (!appointment?.technicianId) {
        setNoTechnicianNoticeId(apptId);
        return;
      }
      const technicianName = technicians.find(
        (technician) => technician.technicianId === appointment.technicianId,
      )?.user?.fullName;
      if (
        !window.confirm(
          `Confirm reservation #${apptId} with ${technicianName || 'the selected technician'}?`,
        )
      ) {
        return;
      }
    }
    setNoTechnicianNoticeId(null);
    if (
      status === 'CANCELLED' &&
      !window.confirm(`Cancel appointment #${apptId}?`)
    ) {
      return;
    }
    if (status !== 'CANCELLED' && status !== 'CONFIRMED' && !confirmAction(`mark appointment #${apptId} as ${status.toLowerCase()}`)) return;
    setError('');
    setMessage('');
    try {
      await appointmentsApi.update(apptId, { status });
      acknowledgeManagerNotification('reservation', apptId);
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
              ? 'Review customer reservations and manage technician assignments'
              : 'Choose a slot from the live workshop schedule'}
          </p>
        </div>
        {!isManager && (
          <button
            type="button"
            className="btn btn-primary"
            aria-expanded={showBookingCard}
            onClick={() => setShowBookingCard((open) => !open)}
          >
            {showBookingCard ? 'Close' : 'Add Reservation'}
          </button>
        )}
      </div>

      <PageNotificationAlert section="reservations" />

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {!isManager && showBookingCard && <div className="card">
        <div className="reservation-booking-card-heading">
          <h3 className="card-title">Make Reservation</h3>
        </div>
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
      </div>}

      <div className="card">
        <div className="reservation-appointments-heading">
          <h3 className="card-title">Appointments</h3>
          {!isManager && (
            <div className="reservation-list-controls">
              <label className="reservation-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={appointmentSearch}
                  onChange={(event) => setAppointmentSearch(event.target.value)}
                  placeholder="Search appointments"
                  aria-label="Search appointments"
                />
              </label>
              <div className="reservation-filter-control">
                <button
                  type="button"
                  className="btn btn-secondary reservation-filter-button"
                  aria-expanded={isAppointmentFilterOpen}
                  onClick={() => setIsAppointmentFilterOpen((open) => !open)}
                >
                  <Filter size={15} />
                  Filter
                  <ChevronDown size={15} />
                </button>
                {isAppointmentFilterOpen && (
                  <div
                    className="reservation-filter-menu"
                    role="group"
                    aria-label="Filter appointments by status"
                  >
                    {([
                      ['ALL', 'All appointments'],
                      ['PENDING', 'Pending'],
                      ['CONFIRMED', 'Confirmed'],
                      ['CANCELLED', 'Cancelled'],
                    ] as const).map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={appointmentStatusFilter === value ? 'active' : ''}
                        aria-pressed={appointmentStatusFilter === value}
                        onClick={() => {
                          setAppointmentStatusFilter(value);
                          setIsAppointmentFilterOpen(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        {isManager && (
          <div className="service-record-search-bar">
            <label className="reservation-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={appointmentSearch}
                onChange={(event) => setAppointmentSearch(event.target.value)}
                placeholder="Search reservations"
                aria-label="Search reservations"
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary vehicle-refresh-button"
              onClick={() => void loadAll()}
              disabled={loading}
              aria-label="Refresh reservations"
              title="Refresh reservations"
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {loading ? (
          <p>Loading appointments...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {isManager && <th>Reservation ID</th>}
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
                    <td colSpan={isManager ? 7 : 5}>No reservations found.</td>
                  </tr>
                ) : visibleAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={isManager ? 7 : 5}>No appointments match your search or filter.</td>
                  </tr>
                ) : (
                  pageAppointments.map((a) => (
                    <tr key={a.appointmentId}>
                      {isManager && <td>#{a.appointmentId}</td>}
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
                        a.status !== 'CANCELLED' &&
                        (a.status !== 'CONFIRMED' || !a.technicianId) ? (
                          <select
                            value={a.technicianId ?? ''}
                            onChange={(e) => {
                              setNoTechnicianNoticeId(null);
                              handleAssignTechnician(a.appointmentId, e.target.value);
                            }}
                          >
                            <option value="">Select technician</option>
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
                        <div className="reservation-manager-actions">
                          {noTechnicianNoticeId === a.appointmentId && (
                            <span className="reservation-no-technician" role="alert">
                              No technician selected
                            </span>
                          )}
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
                        </div>
                      </td>}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        <TablePagination page={appointmentsPage} totalItems={visibleAppointments.length} onPageChange={setAppointmentsPage} disabled={loading} />
      </div>
    </div>
  );
};
