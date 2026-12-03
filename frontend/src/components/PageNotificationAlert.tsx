import React from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

type NotificationSection =
  | 'reservations'
  | 'vehicleServices'
  | 'inventory'
  | 'maintenance'
  | 'billing'
  | 'users';

interface DashboardOutletContext {
  notificationCounts: Record<string, number>;
}

export const PageNotificationAlert: React.FC<{ section: NotificationSection }> = ({ section }) => {
  const { notificationCounts } = useOutletContext<DashboardOutletContext>();
  const { user } = useAuth();
  const count = notificationCounts[section] ?? 0;
  if (!count) return null;

  const message = section === 'reservations'
    ? user?.role === 'WORKSHOP_MANAGER'
      ? `${count} pending reservation${count === 1 ? '' : 's'} need review.`
      : `${count} reservation${count === 1 ? '' : 's'} are awaiting confirmation.`
    : section === 'vehicleServices'
      ? user?.role === 'CUSTOMER'
        ? `${count} completed service${count === 1 ? '' : 's'} ${count === 1 ? 'is' : 'are'} ready for pickup.`
        : user?.role === 'TECHNICIAN'
          ? `${count} confirmed appointment${count === 1 ? '' : 's'} ${count === 1 ? 'is' : 'are'} waiting for service updates.`
          : `${count} vehicle service${count === 1 ? '' : 's'} need attention, including active work or invoices to prepare.`
      : section === 'inventory'
        ? `${count} low-stock product${count === 1 ? '' : 's'} need restocking.`
        : section === 'maintenance'
          ? `${count} maintenance reminder${count === 1 ? '' : 's'} ${count === 1 ? 'is' : 'are'} due.`
          : section === 'billing'
            ? `${count} invoice${count === 1 ? '' : 's'} ${count === 1 ? 'has' : 'have'} an outstanding balance.`
            : `${count} user account${count === 1 ? '' : 's'} ${count === 1 ? 'is' : 'are'} pending review.`;

  return (
    <div className="page-notification-alert" role="status" aria-live="polite">
      <strong>Attention:</strong> {message}
    </div>
  );
};
