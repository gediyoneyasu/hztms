import { useState, useEffect, useCallback } from 'react';
import {
  History,
  FileSpreadsheet,
  Database,
  Trash2,
  Download,
  Search,
  Calendar,
  SlidersHorizontal,
} from 'lucide-react';
import { API_URL } from '../../../utils/constants.js';
import Modal from '../../../components/ui/Modal/Modal.jsx';

export default function BookingHistoryPanel({ token, onNotify }) {
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    bookingStatus: 'ALL',
    paymentStatus: 'ALL',
    passenger: '',
    trip: '',
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], allMatchingIds: [], total: 0, totalPages: 1, estimatedBytes: 0 });
  const [loading, setLoading] = useState(false);

  const [selectedIds, setSelectedIds] = useState([]);
  const [activeBackup, setActiveBackup] = useState(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [backups, setBackups] = useState([]);
  const [backupDateFilter, setBackupDateFilter] = useState('');
  const [backupAdminFilter, setBackupAdminFilter] = useState('');
  const [retentionDays, setRetentionDays] = useState(90);
  const [graceDays, setGraceDays] = useState(7);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const loadHistory = useCallback(async (targetPage = page) => {
    if (!token) return;
    setLoading(true);
    setErr('');
    try {
      const params = new URLSearchParams({
        ...filters,
        page: String(targetPage),
        limit: '20',
      });
      const res = await fetch(`${API_URL}/bookings/history?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to load booking history');
      setData(json);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [token, filters, page]);

  const loadBackups = useCallback(async () => {
    if (!token) return;
    try {
      const params = new URLSearchParams({
        date: backupDateFilter,
        admin: backupAdminFilter,
      });
      const res = await fetch(`${API_URL}/bookings/backups?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json)) setBackups(json);
    } catch {
      // ignore
    }
  }, [token, backupDateFilter, backupAdminFilter]);

  useEffect(() => {
    loadHistory(page);
  }, [loadHistory, page]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const toggleSelect = (id) => {
    setActiveBackup(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllMatching = () => {
    setActiveBackup(null);
    setSelectedIds(data.allMatchingIds || []);
  };

  const clearSelection = () => {
    setActiveBackup(null);
    setSelectedIds([]);
  };

  const handleExportExcel = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/history/export`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ ids: selectedIds, filters }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Excel export failed');
      setActiveBackup(json.backup);
      onNotify?.(`Backup stored & downloading: ${json.backup.filename} (${json.backup.recordCount} records)`);
      await handleDownloadBackup(json.backup);
      loadBackups();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (!activeBackup?._id || selectedIds.length === 0) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/history/delete`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ ids: selectedIds, backupId: activeBackup._id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Deletion failed');
      onNotify?.(json.message);
      setConfirmDeleteOpen(false);
      setSelectedIds([]);
      setActiveBackup(null);
      loadHistory(1);
      loadBackups();
    } catch (e) {
      setErr(e.message);
      setConfirmDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBackup = async (backup) => {
    try {
      const res = await fetch(`${API_URL}/bookings/backups/${backup._id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Could not download backup file.');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backup.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleDeleteBackup = async (backup) => {
    if (!window.confirm(`Delete backup ${backup.filename}?`)) return;
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/backups/${backup._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Could not delete backup');
      onNotify?.(json.message);
      loadBackups();
    } catch (e) {
      setErr(e.message);
    }
  };

  const scanRetentionEligible = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/retention/eligible?retentionDays=${retentionDays}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Retention scan failed');
      setData({
        items: json.items || [],
        allMatchingIds: json.allEligibleIds || [],
        total: json.total || 0,
        page: 1,
        totalPages: 1,
        estimatedBytes: json.estimatedBytes || 0,
      });
      setSelectedIds(json.allEligibleIds || []);
      onNotify?.(`Retention scan (${retentionDays}d): found ${json.total} eligible record(s).`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyIntegrity = async (backup) => {
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/backups/${backup._id}/verify`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.valid) throw new Error(json.message || 'Checksum verification failed!');
      onNotify?.(`SHA-256 verified OK (${json.recordCount} records): ${json.sha256.slice(0, 16)}...`);
      loadBackups();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleQuarantineSelected = async () => {
    if (!activeBackup?._id || selectedIds.length === 0) return;
    if (!window.confirm(`Approve & quarantine ${selectedIds.length} record(s) with a ${graceDays}-day grace period?`)) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/history/quarantine`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ ids: selectedIds, backupId: activeBackup._id, graceDays }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Quarantine failed');
      onNotify?.(json.message);
      setSelectedIds([]);
      setActiveBackup(null);
      loadHistory(1);
      loadBackups();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePermanentDeleteBackup = async (backup) => {
    if (!window.confirm(`Permanently delete quarantined records for ${backup.filename}?`)) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/bookings/history/permanent-delete`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ backupId: backup._id, forceGraceOverride: graceDays === 0 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Permanent deletion failed');
      onNotify?.(json.message);
      loadHistory(1);
      loadBackups();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-section">
      <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <History size={24} /> Booking History &amp; Data Archive
      </h1>

      {err && <div className="auth-error" style={{ marginBottom: 14 }}>{err}</div>}

      <div className="card" style={{ padding: 18, marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontWeight: 700 }}>
          <SlidersHorizontal size={16} /> Filter Historical Records (by Booking Creation Date)
        </div>
        <div className="grid-3" style={{ gap: 10 }}>
          <div>
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}><Calendar size={13} /> Start Date</label>
            <input type="date" className="field" value={filters.startDate} onChange={(e) => { setPage(1); setFilters({ ...filters, startDate: e.target.value }); }} />
          </div>
          <div>
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}><Calendar size={13} /> End Date</label>
            <input type="date" className="field" value={filters.endDate} onChange={(e) => { setPage(1); setFilters({ ...filters, endDate: e.target.value }); }} />
          </div>
          <div>
            <label style={{ fontSize: 12 }}>Booking Status</label>
            <select className="field" value={filters.bookingStatus} onChange={(e) => { setPage(1); setFilters({ ...filters, bookingStatus: e.target.value }); }}>
              <option value="ALL">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12 }}>Payment Status</label>
            <select className="field" value={filters.paymentStatus} onChange={(e) => { setPage(1); setFilters({ ...filters, paymentStatus: e.target.value }); }}>
              <option value="ALL">All Payments</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
              <option value="Failed">Failed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}><Search size={13} /> Passenger</label>
            <input className="field" placeholder="Name, email, or phone..." value={filters.passenger} onChange={(e) => { setPage(1); setFilters({ ...filters, passenger: e.target.value }); }} />
          </div>
          <div>
            <label style={{ fontSize: 12 }}>Trip / Bus</label>
            <input className="field" placeholder="Destination or Bus ID..." value={filters.trip} onChange={(e) => { setPage(1); setFilters({ ...filters, trip: e.target.value }); }} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => loadHistory(1)}>
            Apply Filters
          </button>
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '6px 12px', fontSize: 12 }}
            onClick={() => {
              setPage(1);
              setFilters({ startDate: '', endDate: '', bookingStatus: 'ALL', paymentStatus: 'ALL', passenger: '', trip: '' });
            }}
          >
            Reset Filters
          </button>
          <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            Retention (days):
            <input type="number" min="0" className="field" style={{ width: 70, padding: '4px 8px' }} value={retentionDays} onChange={(e) => setRetentionDays(Number(e.target.value) || 0)} />
            Grace (days):
            <input type="number" min="0" className="field" style={{ width: 65, padding: '4px 8px' }} value={graceDays} onChange={(e) => setGraceDays(Number(e.target.value) || 0)} />
            <button type="button" className="btn btn-outline" style={{ padding: '6px 10px', fontSize: 12 }} onClick={scanRetentionEligible}>
              Scan Eligible
            </button>
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: 13 }}>
            Matching: <b>{data.total}</b> records · Est. size: <b>{(data.estimatedBytes / 1024).toFixed(1)} KB</b> · Selected: <b>{selectedIds.length}</b>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" style={{ fontSize: 12 }} onClick={selectAllMatching} disabled={!data.allMatchingIds?.length}>
              Select All Matching ({data.total})
            </button>
            <button type="button" className="btn btn-outline" style={{ fontSize: 12 }} onClick={clearSelection} disabled={selectedIds.length === 0}>
              Clear
            </button>
            <button type="button" className="btn btn-primary" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={handleExportExcel} disabled={selectedIds.length === 0 || busy}>
              <FileSpreadsheet size={15} /> {busy ? 'Exporting...' : 'Export to Excel (.xlsx)'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              disabled={!activeBackup || selectedIds.length === 0 || busy}
              onClick={handleQuarantineSelected}
            >
              Approve &amp; Quarantine (Stage 1)
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, borderColor: activeBackup ? '#ef4444' : undefined, color: activeBackup ? '#dc2626' : undefined }}
              disabled={!activeBackup || selectedIds.length === 0 || busy}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 size={15} /> Delete Selected Records
            </button>
          </div>
        </div>

        {activeBackup && (
          <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 8, background: '#f0fdf4', border: '1px solid #86efac', fontSize: 13, color: '#166534' }}>
            Backup ready: <b>{activeBackup.filename}</b> ({activeBackup.recordCount} records, {(activeBackup.fileSizeBytes / 1024).toFixed(1)} KB). You may now delete the selected records.
          </div>
        )}
      </div>

      <div className="tw" style={{ marginBottom: 24 }}>
        <table>
          <thead>
            <tr>
              <th>Select</th>
              <th>Ticket / Ref</th>
              <th>Passenger</th>
              <th>Trip</th>
              <th>Created Date</th>
              <th>Status / Payment</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7">Loading records...</td></tr>
            ) : data.items.length === 0 ? (
              <tr><td colSpan="7">No historical records match your filters.</td></tr>
            ) : (
              data.items.map((b) => (
                <tr key={b._id}>
                  <td>
                    <input type="checkbox" checked={selectedIds.includes(b._id)} onChange={() => toggleSelect(b._id)} />
                  </td>
                  <td>
                    <b>{b.ticketCode || b.paymentReference || String(b._id).slice(-6).toUpperCase()}</b>
                  </td>
                  <td>{b.passengerName}<br /><small className="muted">{b.userEmail}</small></td>
                  <td>{b.scheduleId ? `${b.scheduleId.from || 'Hossana'} → ${b.scheduleId.to}` : 'N/A'}</td>
                  <td><small>{new Date(b.createdAt).toLocaleString()}</small></td>
                  <td>
                    <span className={`st ${b.status}`}>{b.status}</span>{' '}
                    <span className={`st ${b.paymentStatus === 'Paid' ? 'Confirmed' : 'Pending'}`}>{b.paymentStatus}</span>
                  </td>
                  <td><b>ETB {b.totalPrice || 0}</b></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data.totalPages > 1 && (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 26 }}>
          <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
          <span style={{ alignSelf: 'center', fontSize: 13 }}>Page {data.page} of {data.totalPages}</span>
          <button type="button" className="btn btn-outline" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {/* BACKUP MANAGEMENT SECTION */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: 18 }}>
            <Database size={18} /> Backup Management
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="date" className="field" value={backupDateFilter} onChange={(e) => setBackupDateFilter(e.target.value)} />
            <input className="field" placeholder="Filter by admin email..." value={backupAdminFilter} onChange={(e) => setBackupAdminFilter(e.target.value)} />
          </div>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Filename</th>
                <th>Records</th>
                <th>Size</th>
                <th>Admin</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {backups.length === 0 ? (
                <tr><td colSpan="6">No backups generated yet.</td></tr>
              ) : (
                backups.map((bk) => (
                  <tr key={bk._id}>
                    <td><code>{bk.filename}</code><br /><small className="muted">{new Date(bk.createdAt).toLocaleString()}</small></td>
                    <td>{bk.recordCount}</td>
                    <td>{(bk.fileSizeBytes / 1024).toFixed(1)} KB</td>
                    <td><small>{bk.adminEmail}</small></td>
                    <td><span className={`st ${bk.status === 'Valid' ? 'Confirmed' : 'Cancelled'}`}>{bk.status}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {bk.status !== 'Deleted' && (
                        <>
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => handleDownloadBackup(bk)}>
                            <Download size={13} /> Download
                          </button>
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleVerifyIntegrity(bk)}>
                            Verify SHA-256
                          </button>
                          {bk.cleanupStage === 'Quarantined' && (
                            <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12, background: '#dc2626', borderColor: '#dc2626' }} onClick={() => handlePermanentDeleteBackup(bk)}>
                              Permanent Delete (Stage 2)
                            </button>
                          )}
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => handleDeleteBackup(bk)}>
                            <Trash2 size={13} /> Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={confirmDeleteOpen} onClose={() => setConfirmDeleteOpen(false)}>
        <h3>Confirm Record Deletion</h3>
        <p style={{ margin: '10px 0', fontSize: 14 }}>
          You are about to permanently delete <b>{selectedIds.length}</b> booking record(s).
        </p>
        <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
          Verified backup: <code>{activeBackup?.filename}</code>
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => setConfirmDeleteOpen(false)}>Cancel</button>
          <button type="button" className="btn btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={busy} onClick={handleDeleteSelected}>
            {busy ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
