import React, { useState } from 'react';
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
