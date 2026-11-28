import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DashboardSummary } from '../types';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    dashboardApi
      .getSummary()
      .then(setSummary)
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  if (!user) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Dashboard</h2>
          <p className="page-subtitle">
            Welcome back, {user.fullName} ({user.role.replace(/_/g, ' ')})
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading && <div className="card">Loading dashboard metrics...</div>}

      {summary && user.role === 'WORKSHOP_MANAGER' && (
        <div className="grid-stats">
          <div className="stat-card">
            <div className="stat-label">Customers</div>
            <div className="stat-value">{summary.customersCount ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Technicians</div>
            <div className="stat-value">{summary.techniciansCount ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Registered Vehicles</div>
            <div className="stat-value">{summary.vehiclesCount ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Pending Reservations</div>
            <div className="stat-value">{summary.pendingAppointments ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Confirmed Bookings</div>
            <div className="stat-value">{summary.confirmedAppointments ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Low-Stock Items</div>
            <div className="stat-value">{summary.lowStockItems ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Unpaid Invoices</div>
            <div className="stat-value">{summary.unpaidInvoices ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Collected</div>
            <div className="stat-value">
              ₱{(summary.totalCollectedRevenue ?? 0).toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {summary && user.role === 'CUSTOMER' && (
        <div className="grid-stats">
          <div className="stat-card">
            <div className="stat-label">My Vehicles</div>
            <div className="stat-value">{summary.vehiclesCount ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Upcoming Reservations</div>
            <div className="stat-value">{summary.upcomingAppointmentsCount ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Maintenance Reminders</div>
            <div className="stat-value">{summary.activeRemindersCount ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Open Invoices</div>
            <div className="stat-value">{summary.unpaidInvoicesCount ?? 0}</div>
          </div>
        </div>
      )}

      {summary && user.role === 'TECHNICIAN' && (
        <div className="grid-stats">
          <div className="stat-card">
            <div className="stat-label">Assigned Appointments</div>
            <div className="stat-value">{summary.assignedTotal ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Active Services</div>
            <div className="stat-value">{summary.activeServices ?? 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Completed Services</div>
            <div className="stat-value">{summary.completedServices ?? 0}</div>
          </div>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Quick Actions</h3>
        <div className="actions-row">
          {user.role === 'CUSTOMER' && (
            <>
              <Link className="btn btn-primary" to="/reservations">
                Make Reservation
              </Link>
              <Link className="btn btn-secondary" to="/vehicles">
                Manage Vehicles
              </Link>
              <Link className="btn btn-secondary" to="/maintenance">
                Maintenance Reminders
              </Link>
              <Link className="btn btn-secondary" to="/billing">
                View Invoices
              </Link>
            </>
          )}
          {user.role === 'TECHNICIAN' && (
            <>
              <Link className="btn btn-primary" to="/vehicle-services">
                Assigned Vehicle Services
              </Link>
              <Link className="btn btn-secondary" to="/inventory">
                Check Inventory Stock
              </Link>
              <Link className="btn btn-secondary" to="/maintenance">
                Maintenance Reminders
              </Link>
            </>
          )}
          {user.role === 'WORKSHOP_MANAGER' && (
            <>
              <Link className="btn btn-primary" to="/reservations">
                Manage Reservations
              </Link>
              <Link className="btn btn-secondary" to="/vehicle-services">
                Monitor Services
              </Link>
              <Link className="btn btn-secondary" to="/inventory">
                Inventory & Stock
              </Link>
              <Link className="btn btn-secondary" to="/billing">
                Billing & Payments
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
