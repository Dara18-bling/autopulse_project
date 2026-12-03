import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  Car,
  CreditCard,
  House,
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
import {
  appointmentsApi,
  billingApi,
  inventoryApi,
  maintenanceApi,
  usersApi,
  vehicleServicesApi,
} from '../api/autopulse';
import { Appointment, PaginatedResponse } from '../types';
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
    to: '/home',
    label: 'Home',
    icon: <House size={17} />,
    roles: ['CUSTOMER'],
  },
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard size={17} />,
    roles: ['WORKSHOP_MANAGER'],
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
    label: 'Users',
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
  const location = useLocation();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [notificationCounts, setNotificationCounts] = useState<Record<string, number>>({});
  const [informationalItemIds, setInformationalItemIds] = useState({
    reservations: [] as number[],
    vehicleServices: [] as number[],
  });
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const lastViewedPath = useRef<string | null>(null);

  const loadAllPages = useCallback(async <T,>(load: (page: number) => Promise<PaginatedResponse<T>>) => {
    const firstPage = await load(1);
    const items = [...firstPage.data];
    for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
      const result = await load(page);
      items.push(...result.data);
    }
    return items;
  }, []);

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

  const getViewedIds = useCallback((kind: 'customer-reservations' | 'customer-vehicle-services') => {
    if (!user) return new Set<number>();
    try {
      const saved = window.localStorage.getItem(
        `autopulse:viewed-notifications:${user.userId}:${kind}`,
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

  const saveViewedIds = useCallback((kind: 'customer-reservations' | 'customer-vehicle-services', ids: Set<number>) => {
    if (!user) return;
    window.localStorage.setItem(
      `autopulse:viewed-notifications:${user.userId}:${kind}`,
      JSON.stringify([...ids]),
    );
  }, [user]);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;

    try {
      const isManager = user.role === 'WORKSHOP_MANAGER';
      const canUseInventory = isManager || user.role === 'TECHNICIAN';
      const [pendingAppointments, serviceAppointments, lowStockItems, reminders, unpaidInvoices, partialInvoices, pendingUsers] = await Promise.all([
        isManager || user.role === 'CUSTOMER'
          ? loadAllPages((page) => appointmentsApi.list({ status: 'PENDING', page, limit: 100 }))
          : Promise.resolve([] as Appointment[]),
        loadAllPages((page) => vehicleServicesApi.list({ page, limit: 100 })),
        canUseInventory ? inventoryApi.listLowStock() : Promise.resolve([]),
        loadAllPages((page) => maintenanceApi.list({ page, limit: 100 })),
        user.role === 'CUSTOMER' || isManager
          ? loadAllPages((page) => billingApi.listInvoices({ paymentStatus: 'UNPAID', page, limit: 100 }))
          : Promise.resolve([]),
        user.role === 'CUSTOMER' || isManager
          ? loadAllPages((page) => billingApi.listInvoices({ paymentStatus: 'PARTIALLY_PAID', page, limit: 100 }))
          : Promise.resolve([]),
        isManager
          ? loadAllPages((page) => usersApi.list({ accountStatus: 'PENDING', page, limit: 100 }))
          : Promise.resolve([]),
      ]);

      const customerReservationIds = user.role === 'CUSTOMER'
        ? pendingAppointments.map((item) => item.appointmentId)
        : [];
      const customerServiceIds = user.role === 'CUSTOMER'
        ? serviceAppointments.filter((item) => item.serviceProgress === 'COMPLETED').map((item) => item.appointmentId)
        : [];
      setInformationalItemIds({
        reservations: customerReservationIds,
        vehicleServices: customerServiceIds,
      });

      const viewedReservationIds = user.role === 'CUSTOMER'
        ? getViewedIds('customer-reservations')
        : new Set<number>();
      const viewedServiceIds = user.role === 'CUSTOMER'
        ? getViewedIds('customer-vehicle-services')
        : new Set<number>();
      const nextCounts: Record<string, number> = {
        reservations: user.role === 'CUSTOMER'
          ? pendingAppointments.filter((item) => !viewedReservationIds.has(item.appointmentId)).length
          : pendingAppointments.length,
        vehicleServices: serviceAppointments.filter((item) => {
          if (user.role === 'TECHNICIAN') {
            return item.status === 'CONFIRMED' && item.serviceProgress !== 'COMPLETED' && item.serviceProgress !== 'RELEASED';
          }
          if (user.role === 'CUSTOMER') {
            return item.serviceProgress === 'COMPLETED' &&
              !viewedServiceIds.has(item.appointmentId);
          }
          return item.serviceProgress !== null && item.serviceProgress !== 'RELEASED' &&
            (item.serviceProgress !== 'COMPLETED' || !item.invoice);
        }).length,
        maintenance: reminders.filter((item) => item.isDue).length,
        billing: unpaidInvoices.length + partialInvoices.length,
        users: pendingUsers.length,
      };

      if (canUseInventory) nextCounts.inventory = lowStockItems.length;

      if (isManager) {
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
        nextCounts.reservations = pendingAppointments.filter(
          (item) => !activeReservationAcknowledgements.has(item.appointmentId),
        ).length;
        nextCounts.inventory = lowStockItems.filter(
          (item) => !activeInventoryAcknowledgements.has(item.itemId),
        ).length;
      }

      setNotificationCounts(nextCounts);
      setNotificationsLoaded(true);
    } catch {
      // Keep the last known counts if a refresh fails.
    }
  }, [getAcknowledgedIds, getViewedIds, loadAllPages, user]);

  useEffect(() => {
    setNotificationsLoaded(false);
    lastViewedPath.current = null;
  }, [user?.userId]);

  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER' || !notificationsLoaded) return;

    const section = location.pathname === '/reservations'
      ? 'reservations'
      : location.pathname === '/vehicle-services'
        ? 'vehicleServices'
        : null;
    if (!section) {
      lastViewedPath.current = location.pathname;
      return;
    }
    const viewKey = `${user.userId}:${location.pathname}`;
    if (lastViewedPath.current === viewKey) return;
    lastViewedPath.current = viewKey;

    const storageKind = section === 'reservations'
      ? 'customer-reservations'
      : 'customer-vehicle-services';
    const viewedIds = getViewedIds(storageKind);
    informationalItemIds[section].forEach((id) => viewedIds.add(id));
    saveViewedIds(storageKind, viewedIds);
    setNotificationCounts((current) => ({ ...current, [section]: 0 }));
  }, [
    getViewedIds,
    informationalItemIds,
    location.pathname,
    notificationsLoaded,
    saveViewedIds,
    user,
  ]);

  useEffect(() => {
    if (!user) return;

    setNotificationsLoaded(false);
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
    window.addEventListener('autopulse:notification-refresh', onFocus);
    window.addEventListener(MANAGER_NOTIFICATION_ACTION, onAction);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('autopulse:notification-refresh', onFocus);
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
          {visibleNav.map((item) => {
            const notificationKey = item.to === '/vehicle-services' ? 'vehicleServices' : item.to.slice(1);
            const count = notificationCounts[notificationKey] ?? 0;
            const alertLabel = notificationKey === 'vehicleServices'
              ? user.role === 'CUSTOMER'
                ? 'ready'
                : user.role === 'TECHNICIAN'
                  ? 'assigned'
                  : 'service alerts'
              : notificationKey === 'reservations'
                ? 'pending'
                : notificationKey === 'inventory'
                  ? 'low stock'
                  : notificationKey === 'maintenance'
                    ? 'due'
                    : notificationKey === 'billing'
                      ? 'outstanding'
                      : 'pending accounts';
            return (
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
                {count > 0 && (
                  <span
                    className="nav-notification-badge"
                    aria-label={`${count} ${alertLabel} ${item.label.toLowerCase()}`}
                  >
                    {Math.min(count, 99)}{count > 99 && '+'}
                  </span>
                )}
              </NavLink>
            );
          })}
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
          <Outlet context={{ notificationCounts }} />
        </main>
      </div>
    </div>
  );
};
