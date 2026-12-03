import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CarFront, CreditCard, Package, Users } from 'lucide-react';
import { dashboardApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { DashboardSummary } from '../types';

type Period = 'year' | 'month' | 'week';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [salesPeriod, setSalesPeriod] = useState<Period>('year');

  useEffect(() => {
    setLoading(true);
    dashboardApi.getSummary(salesPeriod)
      .then(setSummary)
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, [salesPeriod]);

  if (!user) return null;

  return (
    <div>
      <div className="page-header"><div><h2>Dashboard</h2><p className="page-subtitle">Welcome back, {user.fullName} ({user.role.replace(/_/g, ' ')})</p></div></div>
      {error && <div className="alert alert-error">{error}</div>}
      {loading && <div className="card">Loading dashboard metrics...</div>}

      {summary && user.role === 'WORKSHOP_MANAGER' && <ManagerDashboard summary={summary} period={salesPeriod} setPeriod={setSalesPeriod} />}
      {summary && user.role === 'CUSTOMER' && <div className="grid-stats">
        <Stat label="My Vehicles" value={summary.vehiclesCount} /><Stat label="Upcoming Reservations" value={summary.upcomingAppointmentsCount} />
        <Stat label="Maintenance Reminders" value={summary.activeRemindersCount} /><Stat label="Open Invoices" value={summary.unpaidInvoicesCount} />
      </div>}
      {summary && user.role === 'TECHNICIAN' && <div className="grid-stats">
        <Stat label="Assigned Appointments" value={summary.assignedTotal} /><Stat label="Active Services" value={summary.activeServices} /><Stat label="Completed Services" value={summary.completedServices} />
      </div>}

    </div>
  );
};

function Stat({ label, value }: { label: string; value?: number }) {
  return <div className="stat-card"><div className="stat-label">{label}</div><div className="stat-value">{value ?? 0}</div></div>;
}

function ManagerDashboard({ summary, period, setPeriod }: { summary: DashboardSummary; period: Period; setPeriod: (period: Period) => void }) {
  const [salesType, setSalesType] = useState<'serviceSales' | 'productSales'>('serviceSales');
  const cards = [
    { label: 'User Accounts', value: summary.userAccountsCount, Icon: Users, tone: 'blue' },
    { label: 'Registered Vehicles', value: summary.vehiclesCount, Icon: CarFront, tone: 'violet' },
    { label: 'Total Products', value: summary.productsCount, Icon: Package, tone: 'amber' },
    { label: 'Invoices', value: summary.invoicesCount, Icon: CreditCard, tone: 'green' },
  ];
  return <>
    <div className="grid-stats manager-stat-grid">
      {cards.map(({ label, value, Icon, tone }) => (
        <div className="stat-card manager-stat-card" key={label}>
          <div className="stat-label">{label}</div>
          <div className="manager-stat-content">
            <span className={`manager-stat-icon ${tone}`}>
              <Icon size={21} />
            </span>
            <div className="stat-value">{value ?? 0}</div>
          </div>
        </div>
      ))}
    </div>
    <div className="manager-list-grid">
      <ListCard title="Latest Reservations" to="/reservations" empty="No upcoming reservations.">
        {(summary.reservations ?? []).map((item) => <div className="manager-list-row" key={item.appointmentId}><span className="manager-row-icon"><CalendarDays size={17} /></span><div className="manager-row-main"><strong>{item.customer?.fullName ?? 'Customer'}</strong><span>{item.serviceNameSnapshot ?? item.serviceType?.serviceName ?? 'Service'} · {item.vehicle?.plateNumber ?? 'Vehicle'}</span></div><time>{new Date(item.scheduledStart).toLocaleDateString()}</time></div>)}
      </ListCard>
      <ListCard title="Pending Payments" to="/billing" empty="No pending payments.">
        {(summary.pendingPayments ?? []).map((item) => <div className="manager-list-row" key={item.invoiceId}><span className="manager-row-icon amber"><CreditCard size={17} /></span><div className="manager-row-main"><strong>{item.customerName}</strong><span>Invoice #{item.invoiceId} · {item.paymentStatus.replace('_', ' ')}</span></div><b>₱{item.amount.toLocaleString()}</b></div>)}
      </ListCard>
      <ListCard title="Top Products Sold" to="/inventory" empty="No product sales yet.">
        {(summary.topProducts ?? []).map((item, i) => <div className="manager-list-row compact" key={item.id}><span className="manager-rank">{i + 1}</span><div className="manager-row-main"><strong>{item.name}</strong></div><b>{item.quantity} sold</b></div>)}
      </ListCard>
      <ListCard title="Top Services Booked" to="/service-types" empty="No service bookings yet.">
        {(summary.topServices ?? []).map((item, i) => <div className="manager-list-row compact" key={item.id}><span className="manager-rank">{i + 1}</span><div className="manager-row-main"><strong>{item.name}</strong></div><b>{item.bookings} bookings</b></div>)}
      </ListCard>
    </div>
    <section className="card manager-sales-card">
      <div className="manager-card-heading sales-heading"><div><h3 className="card-title">Service &amp; Product Sales</h3><div className="sales-type-tabs">{([{ value: 'serviceSales', label: 'Services' }, { value: 'productSales', label: 'Products' }] as const).map(({ value, label }) => <button type="button" key={value} className={salesType === value ? 'active' : ''} onClick={() => setSalesType(value)}>{label}</button>)}</div></div><div className="sales-period-tabs">{(['year', 'month', 'week'] as const).map((value) => <button type="button" key={value} className={period === value ? 'active' : ''} onClick={() => setPeriod(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div></div>
      <SalesChart rows={summary.sales ?? []} metric={salesType} />
    </section>
  </>;
}

function ListCard({ title, to, empty, children }: { title: string; to: string; empty: string; children: React.ReactNode }) {
  const hasItems = React.Children.count(children) > 0;
  return <section className="card manager-list-card"><div className="manager-card-heading"><h3 className="card-title">{title}</h3><Link to={to}>Show all</Link></div>{hasItems ? children : <p className="manager-empty">{empty}</p>}</section>;
}

function SalesChart({ rows, metric }: { rows: NonNullable<DashboardSummary['sales']>; metric: 'serviceSales' | 'productSales' }) {
  const data = rows.slice(-12);
  if (!data.length) return <div className="manager-empty chart-empty">No sales data available for this period.</div>;
  const values = data.map((row) => row[metric]);
  const max = Math.max(1, ...values);
  const points = values.map((value, i) => `${50 + (i * 620) / Math.max(data.length - 1, 1)},${185 - (value / max) * 145}`);
  const color = metric === 'serviceSales' ? '#4f7cf3' : '#e49a20';
  return <div className="sales-chart-wrap"><svg className="sales-chart" viewBox="0 0 700 230" role="img" aria-label={`${metric === 'serviceSales' ? 'Services' : 'Products'} sales chart`}>
    {[0, 1, 2, 3].map((line) => <g key={line}><line x1="44" x2="680" y1={25 + line * 50} y2={25 + line * 50} stroke="#e8edf4" /><text x="0" y={29 + line * 50} fill="#718096" fontSize="10">₱{Math.round(max * (3 - line) / 3).toLocaleString()}</text></g>)}
    <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    {data.map((row, i) => { const [x, y] = points[i].split(','); return <g key={row.label}><circle cx={x} cy={y} r="4" fill="white" stroke={color} strokeWidth="2.5"><title>{`${row.label}: ₱${row[metric].toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</title></circle><text x={x} y="215" textAnchor="middle" fill="#718096" fontSize="9">{row.label}</text></g>; })}
  </svg></div>;
}
