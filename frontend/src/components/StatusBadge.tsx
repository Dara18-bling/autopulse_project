import React from 'react';

const BADGE_MAP: Record<string, string> = {
  ACTIVE: 'badge-green',
  AVAILABLE: 'badge-green',
  CONFIRMED: 'badge-blue',
  COMPLETED: 'badge-green',
  RELEASED: 'badge-green',
  PAID: 'badge-green',
  INCOMING: 'badge-green',
  RESTOCKED: 'badge-green',
  RETURN: 'badge-blue',
  PENDING: 'badge-amber',
  BUSY: 'badge-amber',
  VEHICLE_RECEIVED: 'badge-blue',
  UNDER_INSPECTION: 'badge-amber',
  IN_PROGRESS: 'badge-blue',
  PARTIALLY_PAID: 'badge-amber',
  SENT: 'badge-blue',
  UNPAID: 'badge-red',
  CANCELLED: 'badge-red',
  DISABLED: 'badge-red',
  UNAVAILABLE: 'badge-red',
  VOIDED: 'badge-red',
  USAGE: 'badge-amber',
  ADJUSTMENT: 'badge-blue',
  DISMISSED: 'badge',
};

export const StatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  if (!status) return <span className="badge">—</span>;
  const cls = BADGE_MAP[status] || '';
  const label = status === 'RESTOCKED' || status === 'INCOMING'
    ? 'Restocked'
    : status.replace(/_/g, ' ');
  return <span className={`badge ${cls}`}>{label}</span>;
};
