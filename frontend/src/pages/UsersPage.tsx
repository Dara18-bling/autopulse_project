import React, { useEffect, useState } from 'react';
import { Ban, Check, Eye, EyeOff, Pencil, RefreshCw, Search, X } from 'lucide-react';
import { techniciansApi, usersApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { PageNotificationAlert } from '../components/PageNotificationAlert';
import { TablePagination, TABLE_PAGE_SIZE } from '../components/TablePagination';
import {
  AccountStatus,
  TechnicianAvailability,
  UserAccount,
  UserRole,
} from '../types';

export const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [role, setRole] = useState<UserRole>('CUSTOMER');
  const [accountStatus, setAccountStatus] = useState<AccountStatus>('ACTIVE');
  const [specialization, setSpecialization] = useState('');
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [availabilityStatus, setAvailabilityStatus] =
    useState<TechnicianAvailability>('AVAILABLE');

  const loadUsers = async () => {
    setLoading(true);
    try {
      const response = await usersApi.list({ limit: 100 });
      setUsers(response.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const openEdit = (user: UserAccount) => {
    setError('');
    setMessage('');
    setEditingUser(user);
    setFullName(user.fullName);
    setEmail(user.email ?? '');
    setPhoneNumber(user.phoneNumber ?? '');
    setRole(user.role);
    setAccountStatus(user.accountStatus);
    setSpecialization(user.technicianProfile?.specialization ?? '');
    setShiftStart(user.technicianProfile?.shiftStart ?? '08:00');
    setShiftEnd(user.technicianProfile?.shiftEnd ?? '17:00');
    setAvailabilityStatus(user.technicianProfile?.availabilityStatus ?? 'AVAILABLE');
    setNewPassword('');
    setShowNewPassword(false);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    const confirmed = window.confirm(
      `Save these changes to ${editingUser.fullName}'s account?`,
    );
    if (!confirmed) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await usersApi.update(editingUser.userId, {
        fullName,
        email,
        phoneNumber,
        role,
        accountStatus,
        ...(newPassword ? { password: newPassword } : {}),
      });

      if (role === 'TECHNICIAN') {
        if (editingUser.technicianProfile) {
          await techniciansApi.update(editingUser.technicianProfile.technicianId, {
            specialization,
            shiftStart,
            shiftEnd,
            availabilityStatus,
          });
        } else {
          await techniciansApi.create({
            userId: editingUser.userId,
            specialization,
            shiftStart,
            shiftEnd,
            availabilityStatus,
          });
        }
      }

      setEditingUser(null);
      setMessage(`User account #${editingUser.userId} updated.`);
      await loadUsers();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (userId: number, status: AccountStatus) => {
    const action = status === 'DISABLED' ? 'disable' : 'activate';
    const target = users.find((user) => user.userId === userId);
    if (!window.confirm(`Are you sure you want to ${action} ${target?.fullName ?? `account #${userId}`}?`)) {
      return;
    }
    setError('');
    setMessage('');
    try {
      await usersApi.updateStatus(userId, status);
      setMessage(`Account #${userId} status updated to ${status}.`);
      await loadUsers();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const visibleUsers = users
    .filter((user) => {
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return [
        String(user.userId),
        user.fullName,
        user.email ?? '',
        user.role.replace(/_/g, ' '),
        user.accountStatus,
      ].some((value) => value.toLowerCase().includes(query));
    })
    .sort((first, second) => first.userId - second.userId);
  const pageUsers = visibleUsers.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search]);
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(visibleUsers.length / TABLE_PAGE_SIZE));
    if (page > lastPage) setPage(lastPage);
  }, [page, visibleUsers.length]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Users</h2>
          <p className="page-subtitle">Manage user accounts and technician profiles.</p>
        </div>
      </div>

      <PageNotificationAlert section="users" />

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3 className="card-title">User Accounts</h3>
        <div className="billing-search-controls">
          <label className="reservation-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search account number, name, email, role, or status"
              aria-label="Search user accounts"
            />
          </label>
          <button type="button" className="btn btn-secondary billing-filter-button" title="Refresh user accounts" aria-label="Refresh user accounts" disabled={loading} onClick={() => void loadUsers()}>
            <RefreshCw size={16} />
          </button>
        </div>
        {loading ? <p>Loading users...</p> : <div className="table-wrap"><table>
          <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{pageUsers.map((user) => <tr key={user.userId}>
            <td>#{user.userId}</td>
            <td>{user.fullName}</td>
            <td>{user.email}</td>
            <td>{user.role.replace(/_/g, ' ')}</td>
            <td><StatusBadge status={user.accountStatus} /></td>
            <td><div className="actions-row">
              <button type="button" className="btn btn-secondary btn-sm billing-icon-action" title="Edit user" aria-label={`Edit ${user.fullName}`} onClick={() => openEdit(user)}>
                <Pencil size={15} />
              </button>
              {user.accountStatus === 'ACTIVE' ? <button type="button" className="btn btn-danger btn-sm billing-icon-action" title="Disable account" aria-label={`Disable ${user.fullName}`} onClick={() => void handleStatusChange(user.userId, 'DISABLED')}>
                <Ban size={15} />
              </button> : <button type="button" className="btn btn-primary btn-sm billing-icon-action" title="Activate account" aria-label={`Activate ${user.fullName}`} onClick={() => void handleStatusChange(user.userId, 'ACTIVE')}>
                <Check size={15} />
              </button>}
            </div></td>
          </tr>)}
          {visibleUsers.length === 0 && <tr><td colSpan={6}>No accounts match your search.</td></tr>}
          </tbody>
        </table></div>}
        <TablePagination page={page} totalItems={visibleUsers.length} onPageChange={setPage} disabled={loading} />
      </div>

      {editingUser && <div className="modal-backdrop" onClick={() => !saving && setEditingUser(null)}>
        <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="edit-user-title" onClick={(event) => event.stopPropagation()}>
          <div className="receipt-actions"><button type="button" className="btn btn-secondary btn-sm receipt-close" aria-label="Close" disabled={saving} onClick={() => setEditingUser(null)}><X size={16} /></button></div>
          <h3 id="edit-user-title" style={{ marginTop: 0 }}>Edit User #{editingUser.userId}</h3>
          <form onSubmit={handleSave}>
            <div className="form-grid">
              <div className="form-group"><label>Full Name</label><input required maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} /></div>
              <div className="form-group"><label>Email</label><input type="email" required maxLength={150} value={email} onChange={(event) => setEmail(event.target.value)} /></div>
              <div className="form-group"><label>Phone</label><input maxLength={20} value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} /></div>
              <div className="form-group"><label>Role</label><select value={role} onChange={(event) => setRole(event.target.value as UserRole)}>
                <option value="CUSTOMER">Customer</option><option value="TECHNICIAN">Technician</option><option value="WORKSHOP_MANAGER">Workshop Manager</option>
              </select></div>
              <div className="form-group"><label>Account Status</label><select value={accountStatus} onChange={(event) => setAccountStatus(event.target.value as AccountStatus)}>
                <option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="DISABLED">Disabled</option>
              </select></div>
              <div className="form-group"><label htmlFor="user-new-password">Set New Password</label><div className="reservation-search"><input id="user-new-password" type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Leave blank to keep current password" /><button type="button" className="btn btn-secondary btn-sm" aria-label={showNewPassword ? 'Hide new password' : 'Show new password'} title={showNewPassword ? 'Hide password' : 'Show password'} onClick={() => setShowNewPassword((visible) => !visible)}>{showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div><small>Use at least 8 characters with uppercase, lowercase, and a number.</small></div>
              {role === 'TECHNICIAN' && <>
                <div className="form-group"><label>Specialization</label><input required maxLength={100} value={specialization} onChange={(event) => setSpecialization(event.target.value)} placeholder="Electrical & Diagnostics" /></div>
                <div className="form-group"><label>Shift Start</label><input type="time" required value={shiftStart} onChange={(event) => setShiftStart(event.target.value)} /></div>
                <div className="form-group"><label>Shift End</label><input type="time" required value={shiftEnd} onChange={(event) => setShiftEnd(event.target.value)} /></div>
                <div className="form-group"><label>Availability</label><select value={availabilityStatus} onChange={(event) => setAvailabilityStatus(event.target.value as TechnicianAvailability)}>
                  <option value="AVAILABLE">Available</option><option value="BUSY">Busy</option><option value="UNAVAILABLE">Unavailable</option>
                </select></div>
              </>}
            </div>
            {role === 'TECHNICIAN' && editingUser.technicianProfile && <p className="billing-subline">Technician profile fields are shown because this user’s role is Technician.</p>}
            <div className="actions-row"><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button><button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setEditingUser(null)}>Cancel</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
};
