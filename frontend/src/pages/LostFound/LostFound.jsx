import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, resolveImageUrl } from '../../utils/constants.js';
import { uploadImage } from '../../services/uploadService.js';
import Modal from '../../components/ui/Modal/Modal.jsx';
import './LostFound.css';

export default function LostFound() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const isLoggedIn = Boolean(user?.token);
  const [searchParams] = useSearchParams();
  const initialTab = ['view', 'lost', 'found'].includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'view';
  const [tab, setTab] = useState(initialTab);

  const [ticketId, setTicketId] = useState('');
  const [foundTicketId, setFoundTicketId] = useState('');
  const [error, setError] = useState('');
  const [claimError, setClaimError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [image, setImage] = useState(null);

  const [lostForm, setLostForm] = useState({
    itemName: '',
    category: '',
    description: '',
    lostDate: '',
    lostLocation: '',
    contactPhone: '',
  });
  const [foundForm, setFoundForm] = useState({
    itemName: '',
    category: '',
    description: '',
    foundDate: '',
    foundLocation: '',
    foundBy: user?.name || '',
    contactPhone: '',
  });
  const [foundItems, setFoundItems] = useState([]);
  const [claimItem, setClaimItem] = useState(null);
  const [claimForm, setClaimForm] = useState({
    claimedBy: user?.name || '',
    claimPhone: user?.phone || '',
    transactionId: '',
    claimNote: '',
  });

  const loadFoundItems = useCallback(() => {
    fetch(`${API_URL}/lost-found/found`)
      .then((res) => res.json())
      .then((data) => setFoundItems(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (tab === 'view') {
      loadFoundItems();
    }
  }, [tab, loadFoundItems]);

  const submitLostItem = async (e) => {
    e.preventDefault();
    if (!ticketId.trim()) {
      setError(
        lang === 'am'
          ? 'የጠፋ እቃ ሪፖርት ለማቅረብ የግብይት መለያ / የቲኬት ኮድ ማስገባት ግዴታ ነው።'
          : 'Transaction ID / Ticket ID is required to report a lost item.'
      );
      return;
    }
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      let imageUrl = '';
      if (image) imageUrl = await uploadImage(image);

      const cleanTxn = ticketId.trim().toUpperCase();
      const res = await fetch(`${API_URL}/lost-found/lost`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          ...lostForm,
          bookingId: cleanTxn,
          transactionId: cleanTxn,
          userEmail: user.email,
          imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to submit lost item');

      setSuccessMsg(
        lang === 'am'
          ? 'የጠፋ እቃ ሪፖርትዎ በተሳካ ሁኔታ ተልኳል! አስተዳዳሪው መረጃውን ደርሶታል።'
          : 'Lost item reported successfully! Admin has been notified.'
      );
      setLostForm({ itemName: '', category: '', description: '', lostDate: '', lostLocation: '', contactPhone: '' });
      setTicketId('');
      setImage(null);
      e.target.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitFoundItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      let imageUrl = '';
      if (image) imageUrl = await uploadImage(image);

      const cleanFoundTxn = foundTicketId.trim().toUpperCase();
      const res = await fetch(`${API_URL}/lost-found/found`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          ...foundForm,
          bookingId: cleanFoundTxn,
          transactionId: cleanFoundTxn,
          userEmail: user.email,
          imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to submit found item');

      setSuccessMsg(
        lang === 'am'
          ? 'የተገኘ እቃ ሪፖርት ተልኳል! አስተዳዳሪው ገምግሞ በቅርቡ ይፋ ያደርገዋል።'
          : 'Found item reported! Admin has been notified and will review before publishing.'
      );
      setFoundForm({ itemName: '', category: '', description: '', foundDate: '', foundLocation: '', foundBy: user?.name || '', contactPhone: '' });
      setFoundTicketId('');
      setImage(null);
      e.target.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitClaim = async (e) => {
    e.preventDefault();
    if (!claimItem) return;
    setClaimError('');
    if (!claimForm.transactionId.trim()) {
      setClaimError(
        lang === 'am'
          ? 'እቃውን ለመጠየቅ የግብይት መለያ / የቲኬት ኮድ ማስገባት ግዴታ ነው።'
          : 'Transaction ID / Ticket ID is required to claim a found item.'
      );
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/lost-found/found/${claimItem._id}/claim`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          ...claimForm,
          transactionId: claimForm.transactionId.trim().toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Claim submission failed');
      setClaimItem(null);
      setClaimError('');
      setClaimForm({ claimedBy: user?.name || '', claimPhone: user?.phone || '', transactionId: '', claimNote: '' });
      setSuccessMsg(
        lang === 'am'
          ? 'የእቃ መጠየቂያዎ ለአስተዳዳሪው ተልኳል!'
          : 'Your claim request has been sent to Admin!'
      );
      loadFoundItems();
    } catch (err) {
      setClaimError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="wrap s lf-page">
      <div className="banner" style={{ borderRadius: '16px', marginBottom: '30px' }}>
        <div className="wrap">
          <h1>{t('lfTitle')}</h1>
          <p>{t('lfSub')}</p>
        </div>
      </div>

      <div className="tabs" style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <button
          type="button"
          className={`btn ${tab === 'view' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => { setTab('view'); setError(''); setSuccessMsg(''); }}
        >
          📦 {t('lfTabView')}
        </button>
        <button
          type="button"
          className={`btn ${tab === 'lost' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => { setTab('lost'); setError(''); setSuccessMsg(''); }}
        >
          🔍 {t('lfTabLost')}
        </button>
        <button
          type="button"
          className={`btn ${tab === 'found' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => { setTab('found'); setError(''); setSuccessMsg(''); }}
        >
          ✨ {t('lfTabFound')}
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {successMsg && <div className="alert-success">✅ {successMsg}</div>}

      {tab === 'lost' && !isLoggedIn && (
        <div className="card" style={{ padding: 32, textAlign: 'center', maxWidth: 540, margin: '20px auto' }}>
          <h3>🔒 {lang === 'am' ? 'መግባት ያስፈልጋል' : 'Sign In Required'}</h3>
          <p className="muted" style={{ margin: '10px 0 20px' }}>
            {lang === 'am'
              ? 'የጠፋ እቃ ሪፖርት ለማቅረብ እባክዎ በቅድሚያ ይግቡ ወይም እንደ ተሳፋሪ ይመዝገቡ።'
              : 'Please sign in or register as a passenger to report a lost item.'}
          </p>
          <Link to="/auth?redirect=/lost-found?tab=lost" className="btn btn-primary">
            {lang === 'am' ? 'ይግቡ / ይመዝገቡ' : 'Sign In / Register'}
          </Link>
        </div>
      )}

      {tab === 'lost' && isLoggedIn && (
        <form className="card register-form" onSubmit={submitLostItem}>
          <h3 className="form-section-title">{t('lfTabLost')}</h3>
          <div className="form-grid">
            <div className="input-group">
              <label>{lang === 'am' ? 'የግብይት መለያ / የቲኬት ኮድ *' : 'Transaction ID / Ticket ID *'}</label>
              <input
                className="field"
                placeholder="TXN-XXXXXX or HZ-XXXXXX"
                value={ticketId}
                onChange={(e) => setTicketId(e.target.value.toUpperCase())}
                required
              />
            </div>
            <div className="input-group">
              <label>{t('lfItemName')}</label>
              <input
                className="field"
                value={lostForm.itemName}
                required
                onChange={(e) => setLostForm({ ...lostForm, itemName: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfCategory')}</label>
              <input
                className="field"
                placeholder={lang === 'am' ? 'ለምሳሌ ቦርሳ፣ ስልክ' : 'e.g. Bag, Phone, ID'}
                value={lostForm.category}
                required
                onChange={(e) => setLostForm({ ...lostForm, category: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfPhone')}</label>
              <input
                className="field"
                value={lostForm.contactPhone}
                required
                onChange={(e) => setLostForm({ ...lostForm, contactPhone: e.target.value })}
              />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('lfDesc')}</label>
              <textarea
                className="field"
                rows="3"
                value={lostForm.description}
                required
                onChange={(e) => setLostForm({ ...lostForm, description: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfDateLost')}</label>
              <input
                className="field"
                type="date"
                value={lostForm.lostDate}
                required
                onChange={(e) => setLostForm({ ...lostForm, lostDate: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfLocLost')}</label>
              <input
                className="field"
                value={lostForm.lostLocation}
                required
                onChange={(e) => setLostForm({ ...lostForm, lostLocation: e.target.value })}
              />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('lfImageOpt')}</label>
              <input
                className="field"
                type="file"
                accept="image/*"
                onChange={(e) => setImage(e.target.files?.[0] || null)}
              />
            </div>
          </div>
          <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
            {saving ? (lang === 'am' ? 'በመላክ ላይ...' : 'Submitting...') : t('lfSubmitLost')}
          </button>
        </form>
      )}

      {tab === 'found' && !isLoggedIn && (
        <div className="card" style={{ padding: 32, textAlign: 'center', maxWidth: 540, margin: '20px auto' }}>
          <h3>🔒 {lang === 'am' ? 'መግባት ያስፈልጋል' : 'Sign In Required'}</h3>
          <p className="muted" style={{ margin: '10px 0 20px' }}>
            {lang === 'am'
              ? 'የተገኘ እቃ ሪፖርት ለማቅረብ እባክዎ በቅድሚያ ይግቡ ወይም እንደ ተሳፋሪ ይመዝገቡ።'
              : 'Please sign in or register as a passenger to submit a found item report.'}
          </p>
          <Link to="/auth?redirect=/lost-found?tab=found" className="btn btn-primary">
            {lang === 'am' ? 'ይግቡ / ይመዝገቡ' : 'Sign In / Register'}
          </Link>
        </div>
      )}

      {tab === 'found' && isLoggedIn && (
        <form className="card register-form" onSubmit={submitFoundItem}>
          <h3 className="form-section-title">{t('lfTabFound')}</h3>
          <p className="muted" style={{ marginBottom: '15px' }}>
            {lang === 'am'
              ? 'ማንኛውም ሰው የተገኘ እቃ ሪፖርት ማድረግ ይችላል። አስተዳዳሪው ገምግሞ ይፋ ያደርገዋል።'
              : 'Anyone can report a found item. Admin is notified immediately and reviews it before publishing.'}
          </p>
          <div className="form-grid">
            <div className="input-group">
              <label>{lang === 'am' ? 'የቲኬት / የግብይት መለያ (አማራጭ)' : 'Ticket ID / Transaction ID (Optional)'}</label>
              <input
                className="field"
                placeholder={lang === 'am' ? 'ካለዎት ያስገቡ (ለተሳፋሪ ሪፖርት) ወይም ባዶ ይተዉት' : 'Optional: HZ-XXXXXX / TXN-XXXXXX (leave blank for Guest)'}
                value={foundTicketId}
                onChange={(e) => setFoundTicketId(e.target.value.toUpperCase())}
              />
            </div>
            <div className="input-group">
              <label>{t('lfItemName')}</label>
              <input
                className="field"
                value={foundForm.itemName}
                required
                onChange={(e) => setFoundForm({ ...foundForm, itemName: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfCategory')}</label>
              <input
                className="field"
                value={foundForm.category}
                required
                onChange={(e) => setFoundForm({ ...foundForm, category: e.target.value })}
              />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('lfDesc')}</label>
              <textarea
                className="field"
                rows="3"
                value={foundForm.description}
                required
                onChange={(e) => setFoundForm({ ...foundForm, description: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfDateFound')}</label>
              <input
                className="field"
                type="date"
                value={foundForm.foundDate}
                required
                onChange={(e) => setFoundForm({ ...foundForm, foundDate: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfLocFound')}</label>
              <input
                className="field"
                value={foundForm.foundLocation}
                required
                onChange={(e) => setFoundForm({ ...foundForm, foundLocation: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfYourName')}</label>
              <input
                className="field"
                value={foundForm.foundBy}
                required
                onChange={(e) => setFoundForm({ ...foundForm, foundBy: e.target.value })}
              />
            </div>
            <div className="input-group">
              <label>{t('lfPhone')}</label>
              <input
                className="field"
                value={foundForm.contactPhone}
                required
                onChange={(e) => setFoundForm({ ...foundForm, contactPhone: e.target.value })}
              />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('lfImageOpt')}</label>
              <input
                className="field"
                type="file"
                accept="image/*"
                onChange={(e) => setImage(e.target.files?.[0] || null)}
              />
            </div>
          </div>
          <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
            {saving ? (lang === 'am' ? 'በመላክ ላይ...' : 'Submitting...') : t('lfSubmitFound')}
          </button>
        </form>
      )}

      {tab === 'view' && (
        <div className="found-grid">
          {foundItems.length === 0 ? (
            <p className="muted">{t('lfNoFound')}</p>
          ) : (
            foundItems.map((item) => {
              const name = lang === 'am' && item.itemName_am ? item.itemName_am : item.itemName;
              const desc = lang === 'am' && item.description_am ? item.description_am : item.description;
              const loc =
                lang === 'am' && item.foundLocation_am
                  ? item.foundLocation_am
                  : item.foundLocation || item.lostLocation;
              return (
                <div key={item._id} className="found-card">
                  {item.imageUrl && (
                    <img
                      src={resolveImageUrl(item.imageUrl)}
                      alt={name}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <div className="found-card-content">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <span className="chip">{item.category}</span>
                      {item.postedByRole === 'Admin' && (
                        <span className="st Confirmed" style={{ fontSize: 10 }}>{t('lfPostedByAdmin')}</span>
                      )}
                    </div>
                    <h3>{name}</h3>
                    <div className="found-meta">📍 {loc}</div>
                    <p style={{ marginTop: '6px', flex: 1, fontSize: 14, color: 'var(--mfg)' }}>{desc}</p>
                    <p style={{ marginTop: '10px', fontSize: '13px', color: 'var(--mfg)' }}>
                      📅 {t('lfFoundOn')}: {item.foundDate || item.lostDate}
                    </p>
                    {item.contactPhone && (
                      <p style={{ fontSize: '12px', color: 'var(--mfg)' }}>📞 {item.contactPhone}</p>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ width: '100%', marginTop: '14px' }}
                      onClick={() => {
                        if (!isLoggedIn) {
                          navigate('/auth?redirect=/lost-found?tab=view');
                          return;
                        }
                        setClaimError('');
                        setClaimItem(item);
                      }}
                      disabled={item.status === 'Returned'}
                    >
                      {item.status === 'Returned'
                        ? (lang === 'am' ? 'ተመልሷል' : 'Returned')
                        : item.status === 'Claim Pending'
                          ? (lang === 'am' ? 'ጥያቄ በመጠባበቅ ላይ' : 'Claim Pending')
                          : !isLoggedIn
                            ? `🔒 ${lang === 'am' ? 'ለመጠየቅ ይግቡ' : 'Sign In to Claim'}`
                            : t('lfClaimBtn')}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <Modal open={!!claimItem} onClose={() => { setClaimItem(null); setClaimError(''); }}>
        <h3>{lang === 'am' ? 'የተገኘ እቃ ይጠይቁ' : 'Claim Found Item'}</h3>
        <p className="muted" style={{ margin: '6px 0 14px' }}>
          {claimItem?.itemName}
        </p>
        {claimError && <div className="alert-error" style={{ marginBottom: 12 }}>{claimError}</div>}
        <form onSubmit={submitClaim} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="field"
            placeholder={lang === 'am' ? 'የግብይት መለያ / የቲኬት ኮድ * (TXN-XXXXXX / HZ-XXXXXX)' : 'Transaction ID / Ticket ID * (TXN-XXXXXX / HZ-XXXXXX)'}
            value={claimForm.transactionId}
            onChange={(e) => setClaimForm({ ...claimForm, transactionId: e.target.value.toUpperCase() })}
            required
          />
          <input
            className="field"
            placeholder={lang === 'am' ? 'ሙሉ ስምዎ' : 'Your Full Name'}
            value={claimForm.claimedBy}
            onChange={(e) => setClaimForm({ ...claimForm, claimedBy: e.target.value })}
            required
          />
          <input
            className="field"
            placeholder={lang === 'am' ? 'ስልክ ቁጥር' : 'Contact Phone'}
            value={claimForm.claimPhone}
            onChange={(e) => setClaimForm({ ...claimForm, claimPhone: e.target.value })}
            required
          />
          <textarea
            className="field"
            rows="3"
            placeholder={lang === 'am' ? 'የእቃውን ልዩ መለያ ወይም የቲኬት ኮድ ይግለጹ...' : 'Describe proof of ownership or ticket code...'}
            value={claimForm.claimNote}
            onChange={(e) => setClaimForm({ ...claimForm, claimNote: e.target.value })}
            required
          />
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? '...' : (lang === 'am' ? 'ጥያቄ ላክ' : 'Submit Claim Request')}
          </button>
        </form>
      </Modal>
    </div>
  );
}
