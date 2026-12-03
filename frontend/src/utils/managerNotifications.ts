export type ManagerNotificationKind = 'reservation' | 'inventory';

export const MANAGER_NOTIFICATION_ACTION = 'autopulse:manager-notification-action';

export const acknowledgeManagerNotification = (
  kind: ManagerNotificationKind,
  id: number,
) => {
  window.dispatchEvent(
    new CustomEvent(MANAGER_NOTIFICATION_ACTION, { detail: { kind, id } }),
  );
};
