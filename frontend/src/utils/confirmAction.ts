export function confirmAction(action: string): boolean {
  return window.confirm(`Are you sure you want to ${action}?`);
}
