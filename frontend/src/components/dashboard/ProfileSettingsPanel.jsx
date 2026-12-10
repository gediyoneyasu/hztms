import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL } from '../../utils/constants.js';
import { isValidLettersName, isValidPhone } from '../../utils/validators.js';

export default function ProfileSettingsPanel({ showDriverFields = false, onUpdated }) {
  const { user, login } = useAuth();
  const { lang } = useLanguage();
  const am = lang === 'am';

  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: user?.address || '',
    licenseNumber: user?.licenseNumber || '',
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [historyItems, setHistoryItems] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [loadingHistory, setLoadingHistory] = useState(true);

  const token = user?.token;

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setLoadingHistory(true);
    try {
      const res = await fetch(`${API_URL}/auth/profile-history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setHistoryItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, [token]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!isValidLettersName(profile.name)) {
      setErr(am ? 'ሙሉ ስም ፊደላትን ብቻ መያዝ አለበት።' : 'Full Name must contain letters only.');
      return;
    }
    if (profile.phone && !isValidPhone(profile.phone)) {
      setErr(am ? 'እባክዎ ትክክለኛ የቁጥር ስልክ ቁጥር ያስገቡ።' : 'Please enter a valid numeric phone number.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'መገለጫ ማዘመን አልተቻለም' : 'Failed to update profile'));
      login(data);
      setMsg(am ? 'መገለጫ በተሳካ ሁኔታ ተዘምኗል!' : 'Profile updated successfully!');
      if (onUpdated) onUpdated(data);
      loadHistory();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (pw.newPassword.length < 6) {
      setErr(am ? 'አዲስ የይለፍ ቃል ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።' : 'New password must be at least 6 characters.');
      return;
    }
    if (pw.newPassword !== pw.confirmPassword) {
      setErr(am ? 'አዲሱ የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም።' : 'New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/auth/change-password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          currentPassword: pw.currentPassword,
          newPassword: pw.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'የይለፍ ቃል መቀየር አልተቻለም' : 'Password change failed'));
      if (data.user) login(data.user);
      setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMsg(am ? 'የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል!' : 'Password changed successfully!');
      loadHistory();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const availableCategories = ['ALL', ...new Set(historyItems.map((h) => h.category))];
  const filteredHistory = historyItems.filter((h) => historyFilter === 'ALL' || h.category === historyFilter);

  const badgeClass = (st) => {
    if (['Confirmed', 'Completed', 'Valid', 'Resolved', 'Accepted', 'Replied'].includes(st)) return 'Confirmed';
    if (['Pending', 'Active', 'Under Review', 'Already Used', 'Pending Acceptance'].includes(st)) return 'Pending';
    if (['Cancelled', 'Invalid', 'Rejected', 'Declined', 'Escalated'].includes(st)) return 'Cancelled';
    return 'Available';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="role-two-col">
        <form className="card role-card" onSubmit={saveProfile}>
          <h3>👤 {am ? 'የመገለጫ ዝርዝሮች' : 'Profile Details'}</h3>
          {err && <div className="booking-error">{err}</div>}
          {msg && <div className="role-success">{msg}</div>}
          <div className="role-form-stack">
            <div className="input-group">
              <label>{am ? 'ሙሉ ስም' : 'Full Name'}</label>
              <input className="field" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required />
            </div>
            {user?.username && (
              <div className="input-group">
                <label>{am ? 'የተጠቃሚ ስም' : 'Username'}</label>
                <input className="field" value={user.username} disabled />
              </div>
            )}
            <div className="input-group">
              <label>{am ? 'ኢሜይል (ሊቀየር አይችልም)' : 'Email (Read-only)'}</label>
              <input className="field" value={user?.email || ''} disabled />
            </div>
            <div className="input-group">
              <label>{am ? 'ሚና' : 'Role'}</label>
              <input className="field" value={user?.role || ''} disabled />
            </div>
            <div className="input-group">
              <label>{am ? 'ስልክ ቁጥር' : 'Phone Number'}</label>
              <input className="field" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </div>
            {showDriverFields && (
              <>
                <div className="input-group">
                  <label>{am ? 'የመንጃ ፈቃድ ቁጥር' : "Driver's License Number"}</label>
                  <input className="field" value={profile.licenseNumber} onChange={(e) => setProfile({ ...profile, licenseNumber: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>{am ? 'አድራሻ' : 'Address'}</label>
                  <input className="field" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
                </div>
              </>
            )}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (am ? 'በማስቀመጥ ላይ...' : 'Saving...') : (am ? 'መገለጫ አስቀምጥ' : 'Save Profile')}
            </button>
          </div>
        </form>

        <form className="card role-card" onSubmit={changePassword}>
          <h3>🔐 {am ? 'የይለፍ ቃል ቀይር' : 'Change Password'}</h3>
          {user?.mustChangePassword && (
            <div className="booking-error" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
              {am ? 'የደህንነት ማሳሰቢያ፡ እባክዎ የመጀመሪያውን የይለፍ ቃልዎን አሁን ይቀይሩ።' : 'Security Notice: Please change your initial password now.'}
            </div>
          )}
          <div className="role-form-stack">
            <div className="input-group">
              <label>{am ? 'የአሁኑ የይለፍ ቃል' : 'Current Password'}</label>
              <input
                type="password"
                className="field"
                value={pw.currentPassword}
                onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
                required={!user?.mustChangePassword}
              />
            </div>
            <div className="input-group">
              <label>{am ? 'አዲስ የይለፍ ቃል (ቢያንስ 6 ፊደላት)' : 'New Password (min 6 chars)'}</label>
              <input
                type="password"
                className="field"
                value={pw.newPassword}
                onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                required
              />
            </div>
            <div className="input-group">
              <label>{am ? 'አዲሱን የይለፍ ቃል ያረጋግጡ' : 'Confirm New Password'}</label>
              <input
                type="password"
                className="field"
                value={pw.confirmPassword}
                onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (am ? 'በማዘመን ላይ...' : 'Updating...') : (am ? 'የይለፍ ቃል አዘምን' : 'Update Password')}
            </button>
          </div>
        </form>
      </div>

      {/* UNIFIED PROFILE HISTORY (PASSENGERS & EMPLOYEES) */}
      <div className="card role-card">
        <div className="role-toolbar">
          <h3 style={{ margin: 0 }}>📜 {am ? `የመገለጫ እንቅስቃሴ ታሪክ (${historyItems.length})` : `Profile Activity History (${historyItems.length})`}</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn ${historyFilter === cat ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '5px 10px', fontSize: 12 }}
                onClick={() => setHistoryFilter(cat)}
              >
                {cat === 'ALL' ? (am ? 'ሁሉም' : 'All') : cat}
              </button>
            ))}
          </div>
        </div>

        {loadingHistory ? (
          <p className="muted">{am ? 'የመገለጫ ታሪክ በመጫን ላይ...' : 'Loading profile history...'}</p>
        ) : filteredHistory.length === 0 ? (
          <p className="muted">{am ? 'እስካሁን የተመዘገበ የመገለጫ ታሪክ የለም።' : 'No activity recorded in your profile history yet.'}</p>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>{am ? 'ምድብ' : 'Category'}</th>
                  <th>{am ? 'ድርጊት እና ዝርዝር' : 'Activity & Details'}</th>
                  <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  <th>{am ? 'ቀን እና ሰዓት' : 'Date & Time'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((h) => (
                  <tr key={h.key}>
                    <td><span className="chip">{h.category}</span></td>
                    <td>
                      <b>{(am && h.title_am) ? h.title_am : h.title_en}</b>
                      {h.relatedId && <span style={{ marginLeft: 6, fontSize: 12 }}><code>{h.relatedId}</code></span>}
                      <div className="muted" style={{ fontSize: 12.5 }}>{(am && h.details_am) ? h.details_am : h.details_en}</div>
                    </td>
                    <td><span className={`st ${badgeClass(h.status)}`}>{h.status}</span></td>
                    <td><small>{h.createdAt ? new Date(h.createdAt).toLocaleString() : '—'}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
