import { useState } from 'react';
import {
  Users,
  Bus,
  Ticket,
  PackageSearch,
  MessageSquareWarning,
  Search,
  UserX,
  UserCheck,
  Trash2,
} from 'lucide-react';
import { API_URL } from '../../../utils/constants.js';
import Modal from '../../../components/ui/Modal/Modal.jsx';
import DriverManagementPanel from './DriverManagementPanel.jsx';
import TicketOfficerPanel from './TicketOfficerPanel.jsx';
import LostFoundOfficerPanel from './LostFoundOfficerPanel.jsx';
import ComplaintOfficerPanel from './ComplaintOfficerPanel.jsx';

export default function UserManagementPanel({
  token,
  currentUserId,
  usersList = [],
  schedules = [],
  routes = [],
  lostItems = [],
  foundItems = [],
  complaints = [],
  onRefresh,
  onNotify,
}) {
  const [subTab, setSubTab] = useState('registered');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockReason, setBlockReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const filteredUsers = usersList.filter((u) => {
    if (statusFilter === 'Active' && (u.status !== 'Active' || u.isBlocked)) return false;
    if (statusFilter === 'Blocked' && u.status !== 'Blocked' && !u.isBlocked) return false;
    if (statusFilter === 'Inactive' && !['PendingVerification', 'PendingReview', 'Suspended'].includes(u.status)) return false;
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return [u.name, u.email, u.phone, u.role]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(term));
  });

  const handleBlock = async (e) => {
    e.preventDefault();
    if (!blockTarget || !blockReason.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/auth/users/${blockTarget._id}/block`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: blockReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Could not block user');
      onNotify?.(json.message);
      setBlockTarget(null);
      setBlockReason('');
      onRefresh?.();
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUnblock = async (userObj) => {
    if (!window.confirm(`Unblock ${userObj.name} (${userObj.email})?`)) return;
    setErr('');
    try {
      const res = await fetch(`${API_URL}/auth/users/${userObj._id}/unblock`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Could not unblock user');
      onNotify?.(json.message);
      onRefresh?.();
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleRemoveUser = async (userObj) => {
    if (!window.confirm(`Permanently remove ${userObj.name} (${userObj.email})? This cannot be undone.`)) return;
    setErr('');
    try {
      const res = await fetch(`${API_URL}/auth/users/${userObj._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Could not remove user');
      onNotify?.(json.message);
      onRefresh?.();
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div className="admin-section">
      <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Users size={24} /> User Management
      </h1>

      <div className="admin-filter-row" style={{ marginBottom: 18 }}>
        {[
          { id: 'registered', label: `Registered Users (${usersList.length})`, icon: <Users size={15} /> },
          { id: 'drivers', label: 'Driver Management', icon: <Bus size={15} /> },
          { id: 'tickets', label: 'Ticket Officer Management', icon: <Ticket size={15} /> },
          { id: 'lostfound', label: 'Lost & Found Officer Management', icon: <PackageSearch size={15} /> },
          { id: 'complaints', label: 'Complaint Officer Management', icon: <MessageSquareWarning size={15} /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn ${subTab === t.id ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '8px 14px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => setSubTab(t.id)}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {err && <div className="auth-error" style={{ marginBottom: 14 }}>{err}</div>}

      {subTab === 'registered' && (
        <>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320 }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--mfg)' }} />
              <input
                className="field"
                style={{ paddingLeft: 32 }}
                placeholder="Search name, email, phone, role..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="field" style={{ maxWidth: 190 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Blocked">Blocked</option>
              <option value="Inactive">Inactive / Pending</option>
            </select>
          </div>

          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Bookings</th>
                  <th>Registered</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr><td colSpan="6">No users match the filter.</td></tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = String(u._id) === String(currentUserId);
                    const blocked = u.status === 'Blocked' || u.isBlocked;
                    return (
                      <tr key={u._id}>
                        <td>
                          <b>{u.name}</b>
                          <br />
                          <small className="muted">{u.email}{u.phone ? ` · ${u.phone}` : ''}</small>
                          {blocked && u.blockedReason && (
                            <div style={{ fontSize: 11, color: '#dc2626', marginTop: 2 }}>Reason: {u.blockedReason}</div>
                          )}
                        </td>
                        <td><span className="chip">{u.role}</span></td>
                        <td>
                          <span className={`st ${blocked ? 'Cancelled' : u.status === 'Active' ? 'Confirmed' : 'Pending'}`}>
                            {blocked ? 'Blocked' : u.status}
                          </span>
                        </td>
                        <td><b>{u.bookingsCount || 0}</b></td>
                        <td><small>{new Date(u.createdAt).toLocaleDateString()}</small></td>
                        <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {blocked ? (
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                              onClick={() => handleUnblock(u)}
                            >
                              <UserCheck size={14} /> Unblock
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-outline"
                              disabled={isSelf}
                              style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, color: '#dc2626', borderColor: '#fecaca' }}
                              onClick={() => { setBlockTarget(u); setBlockReason(''); }}
                            >
                              <UserX size={14} /> Block
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={isSelf}
                            style={{ padding: '6px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, color: '#dc2626', borderColor: '#fecaca' }}
                            onClick={() => handleRemoveUser(u)}
                          >
                            <Trash2 size={14} /> Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {subTab === 'drivers' && (
        <DriverManagementPanel token={token} schedules={schedules} routes={routes} onNotify={onNotify} />
      )}
      {subTab === 'tickets' && (
        <TicketOfficerPanel token={token} onNotify={onNotify} />
      )}
      {subTab === 'lostfound' && (
        <LostFoundOfficerPanel token={token} lostItems={lostItems} foundItems={foundItems} onRefresh={onRefresh} onNotify={onNotify} />
      )}
      {subTab === 'complaints' && (
        <ComplaintOfficerPanel token={token} complaints={complaints} onRefresh={onRefresh} onNotify={onNotify} />
      )}

      <Modal open={!!blockTarget} onClose={() => setBlockTarget(null)}>
        <h3>Block User Account</h3>
        <p className="muted" style={{ fontSize: 13, margin: '6px 0 12px' }}>
          Blocking <b>{blockTarget?.name}</b> ({blockTarget?.email}) prevents login and new bookings while preserving historical records.
        </p>
        <form onSubmit={handleBlock} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <textarea
            className="field"
            rows="3"
            placeholder="Enter reason for blocking this account..."
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            required
          />
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={() => setBlockTarget(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={busy}>
              {busy ? 'Blocking...' : 'Confirm Block User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
