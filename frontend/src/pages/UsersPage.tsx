import React, { useEffect, useState } from 'react';
import { techniciansApi, usersApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import {
  AccountStatus,
  Technician,
  TechnicianAvailability,
  UserAccount,
  UserRole,
} from '../types';

export const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('CUSTOMER');

  const [techUserId, setTechUserId] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, tRes] = await Promise.all([
        usersApi.list({ limit: 100 }),
        techniciansApi.list({ limit: 100 }),
      ]);
      setUsers(uRes.data);
      setTechnicians(tRes.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await usersApi.create({
        fullName,
        email,
        phoneNumber: phoneNumber || undefined,
        password,
        role,
      });
      setFullName('');
      setEmail('');
      setPhoneNumber('');
      setPassword('');
      setMessage('User account created.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleStatusChange = async (userId: number, status: AccountStatus) => {
    setError('');
    setMessage('');
    try {
      await usersApi.updateStatus(userId, status);
      setMessage(`Account #${userId} status updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleCreateTechnician = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await techniciansApi.create({
        userId: Number(techUserId),
        specialization,
        shiftStart,
        shiftEnd,
      });
      setTechUserId('');
      setSpecialization('');
      setMessage('Technician profile created.');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleTechAvailability = async (
    techId: number,
    availabilityStatus: TechnicianAvailability,
  ) => {
    setError('');
    try {
      await techniciansApi.update(techId, { availabilityStatus });
      setMessage(`Technician #${techId} availability set to ${availabilityStatus}.`);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const usersWithoutTechProfile = users.filter((u) => !u.technicianProfile);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>User & Technician Management</h2>
          <p className="page-subtitle">
            Manage customer, technician, and manager accounts, statuses, and shift profiles
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        <h3 className="card-title">Create User Account</h3>
        <form onSubmit={handleCreateUser}>
          <div className="form-grid">
            <div className="form-group">
              <label>Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                <option value="CUSTOMER">Customer</option>
                <option value="TECHNICIAN">Technician</option>
                <option value="WORKSHOP_MANAGER">Workshop Manager</option>
              </select>
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower, digit"
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary">
            Create User
          </button>
        </form>
      </div>

      <div className="card">
        <h3 className="card-title">User Accounts</h3>
        {loading ? (
          <p>Loading users...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.userId}>
                    <td>#{u.userId}</td>
                    <td>{u.fullName}</td>
                    <td>{u.email}</td>
                    <td>{u.role.replace(/_/g, ' ')}</td>
                    <td>
                      <StatusBadge status={u.accountStatus} />
                    </td>
                    <td>
                      <div className="actions-row">
                        {u.accountStatus !== 'ACTIVE' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleStatusChange(u.userId, 'ACTIVE')}
                          >
                            Activate
                          </button>
                        )}
                        {u.accountStatus === 'ACTIVE' && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleStatusChange(u.userId, 'DISABLED')}
                          >
                            Disable
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title">Technician Profiles</h3>
        <form onSubmit={handleCreateTechnician} style={{ marginBottom: 16 }}>
          <div className="form-grid">
            <div className="form-group">
              <label>User Account</label>
              <select
                required
                value={techUserId}
                onChange={(e) => setTechUserId(e.target.value)}
              >
                <option value="">Select user...</option>
                {usersWithoutTechProfile.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.fullName} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Specialization</label>
              <input
                required
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Electrical & Diagnostics"
              />
            </div>
            <div className="form-group">
              <label>Shift Start</label>
              <input
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Shift End</label>
              <input
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-secondary">
            Assign Technician Profile
          </button>
        </form>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Technician</th>
                <th>Specialization</th>
                <th>Shift</th>
                <th>Availability</th>
              </tr>
            </thead>
            <tbody>
              {technicians.map((t) => (
                <tr key={t.technicianId}>
                  <td>#{t.technicianId}</td>
                  <td>{t.user?.fullName}</td>
                  <td>{t.specialization}</td>
                  <td>
                    {t.shiftStart || '—'} - {t.shiftEnd || '—'}
                  </td>
                  <td>
                    <select
                      value={t.availabilityStatus}
                      onChange={(e) =>
                        handleTechAvailability(
                          t.technicianId,
                          e.target.value as TechnicianAvailability,
                        )
                      }
                    >
                      <option value="AVAILABLE">AVAILABLE</option>
                      <option value="BUSY">BUSY</option>
                      <option value="UNAVAILABLE">UNAVAILABLE</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
