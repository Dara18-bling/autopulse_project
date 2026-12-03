import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  Car,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Package,
  User,
  Users,
  Wrench,
  ClipboardList,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LandingLogo } from '../components/landing/LandingLogo';
import { UserRole } from '../types';
import { appointmentsApi, inventoryApi } from '../api/autopulse';
import {
  MANAGER_NOTIFICATION_ACTION,
  ManagerNotificationKind,
} from '../utils/managerNotifications';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard size={17} />,
    roles: ['TECHNICIAN', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/vehicles',
    label: 'Vehicles',
    icon: <Car size={17} />,
    roles: ['CUSTOMER', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/service-types',
    label: 'Services',
    icon: <ClipboardList size={17} />,
    roles: ['CUSTOMER', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/reservations',
    label: 'Reservations',
    icon: <CalendarClock size={17} />,
    roles: ['CUSTOMER', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/vehicle-services',
    label: 'Vehicle Services',
    icon: <Wrench size={17} />,
    roles: ['CUSTOMER', 'TECHNICIAN', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/inventory',
    label: 'Inventory',
    icon: <Package size={17} />,
    roles: ['TECHNICIAN', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/maintenance',
    label: 'Maintenance',
    icon: <Bell size={17} />,
    roles: ['CUSTOMER', 'TECHNICIAN', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/billing',
    label: 'Billing & Payments',
    icon: <CreditCard size={17} />,
    roles: ['CUSTOMER', 'WORKSHOP_MANAGER'],
  },
  {
    to: '/users',
    label: 'Users & Technicians',
    icon: <Users size={17} />,
    roles: ['WORKSHOP_MANAGER'],
  },
  {
    to: '/profile',
    label: 'Profile',
    icon: <User size={17} />,
    roles: ['CUSTOMER', 'TECHNICIAN', 'WORKSHOP_MANAGER'],
  },
];

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [notificationCounts, setNotificationCounts] = useState({
    reservations: 0,
    inventory: 0,
  });

  const getAcknowledgedIds = useCallback((kind: ManagerNotificationKind) => {
    if (!user) return new Set<number>();
    try {
      const saved = window.localStorage.getItem(
        `autopulse:manager-notifications:${user.userId}:${kind}`,
      );
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      return new Set(
        Array.isArray(parsed)
          ? parsed.filter((id): id is number => Number.isInteger(id))
          : [],
      );
    } catch {
      return new Set<number>();
    }
  }, [user]);

  const refreshNotifications = useCallback(async () => {
    if (user?.role !== 'WORKSHOP_MANAGER') return;

    try {
      const [firstPage, lowStockItems] = await Promise.all([
        appointmentsApi.list({ status: 'PENDING', page: 1, limit: 100 }),
        inventoryApi.listLowStock(),
      ]);

      const pendingAppointments = [...firstPage.data];
      const totalPages = firstPage.meta.totalPages;
      for (let page = 2; page <= totalPages; page += 1) {
        const result = await appointmentsApi.list({
          status: 'PENDING',
          page,
          limit: 100,
        });
        pendingAppointments.push(...result.data);
      }

      const reservationAcknowledgements = getAcknowledgedIds('reservation');
      const pendingIds = new Set(pendingAppointments.map((item) => item.appointmentId));
      const activeReservationAcknowledgements = new Set(
        [...reservationAcknowledgements].filter((id) => pendingIds.has(id)),
      );
      const lowStockAcknowledgements = getAcknowledgedIds('inventory');
      const lowStockIds = new Set(lowStockItems.map((item) => item.itemId));
      const activeInventoryAcknowledgements = new Set(
        [...lowStockAcknowledgements].filter((id) => lowStockIds.has(id)),
      );

      window.localStorage.setItem(
        `autopulse:manager-notifications:${user.userId}:reservation`,
        JSON.stringify([...activeReservationAcknowledgements]),
      );
      window.localStorage.setItem(
        `autopulse:manager-notifications:${user.userId}:inventory`,
        JSON.stringify([...activeInventoryAcknowledgements]),
      );

      setNotificationCounts({
        reservations: pendingAppointments.filter(
          (item) => !activeReservationAcknowledgements.has(item.appointmentId),
        ).length,
        inventory: lowStockItems.filter(
          (item) => !activeInventoryAcknowledgements.has(item.itemId),
        ).length,
      });
    } catch {
      // Keep the last known counts if a refresh fails.
    }
  }, [getAcknowledgedIds, user]);

  useEffect(() => {
    if (user?.role !== 'WORKSHOP_MANAGER') return;

    void refreshNotifications();
    const intervalId = window.setInterval(() => void refreshNotifications(), 60_000);
    const onFocus = () => void refreshNotifications();
    const onAction = (event: Event) => {
      const detail = (event as CustomEvent<{
        kind: ManagerNotificationKind;
        id: number;
      }>).detail;
      if (!detail || !Number.isInteger(detail.id)) return;

      const key = `autopulse:manager-notifications:${user.userId}:${detail.kind}`;
      const ids = getAcknowledgedIds(detail.kind);
      ids.add(detail.id);
      window.localStorage.setItem(key, JSON.stringify([...ids]));
      void refreshNotifications();
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener(MANAGER_NOTIFICATION_ACTION, onAction);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(MANAGER_NOTIFICATION_ACTION, onAction);
    };
  }, [getAcknowledgedIds, refreshNotifications, user]);

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className={`layout-shell${user.role === 'WORKSHOP_MANAGER' ? ' manager-layout' : ''}`}>
      {user.role === 'WORKSHOP_MANAGER' && isMenuOpen && <button type="button" className="manager-nav-overlay" aria-label="Close navigation menu" onClick={() => setIsMenuOpen(false)} />}
      <aside className={`sidebar${user.role === 'WORKSHOP_MANAGER' ? ` manager-sidebar${isMenuOpen ? ' is-open' : ''}` : ''}`}>
        <div className="sidebar-brand">
          <LandingLogo onDark />
        </div>
        <div className="sidebar-actions">
          <button
            type="button"
            className="sidebar-menu-toggle"
            aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMenuOpen}
            aria-controls="primary-navigation"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="sidebar-footer">
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={handleLogout}
            >
              <LogOut size={16} />
              Sign Out
            </button>
          </div>
        </div>
        <nav
          id="primary-navigation"
          className={`nav-links${isMenuOpen ? ' is-open' : ''}`}
        >
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `nav-link${isActive ? ' active' : ''}`
              }
              onClick={() => setIsMenuOpen(false)}
            >
              {item.icon}
              <span>{item.label}</span>
              {user.role === 'WORKSHOP_MANAGER' &&
                ((item.to === '/reservations' && notificationCounts.reservations > 0) ||
                  (item.to === '/inventory' && notificationCounts.inventory > 0)) && (
                  <span
                    className="nav-notification-badge"
                    aria-label={`${item.to === '/reservations' ? notificationCounts.reservations : notificationCounts.inventory} ${item.to === '/reservations' ? 'new reservations' : 'low-stock products'}`}
                  >
                    {Math.min(
                      item.to === '/reservations'
                        ? notificationCounts.reservations
                        : notificationCounts.inventory,
                      99,
                    )}
                    {(item.to === '/reservations'
                      ? notificationCounts.reservations
                      : notificationCounts.inventory) > 99 && '+'}
                  </span>
                )}
            </NavLink>
          ))}
          <button
            type="button"
            className="btn btn-secondary mobile-signout"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </nav>
      </aside>
      <div className="main-area">
        <header className="topbar">
          {user.role === 'WORKSHOP_MANAGER' && <button
            type="button"
            className="manager-nav-toggle"
            aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((open) => !open)}
          >{isMenuOpen ? <X size={20} /> : <Menu size={20} />}</button>}
          <div>
            <strong>{user.fullName}</strong>{' '}
            <span className="badge badge-blue">
              {user.role.replace(/_/g, ' ')}
            </span>
          </div>
          <div style={{ fontSize: 13, color: '#64748b' }}>{user.email}</div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
