import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Users, History } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, LOGO_URL, resolveImageUrl } from '../../utils/constants.js';
import { uploadImage, uploadDocument } from '../../services/uploadService.js';
import Modal from '../../components/ui/Modal/Modal.jsx';
import DriverManagementPanel from './panels/DriverManagementPanel.jsx';
import LostFoundOfficerPanel from './panels/LostFoundOfficerPanel.jsx';
import TicketOfficerPanel from './panels/TicketOfficerPanel.jsx';
import ComplaintOfficerPanel from './panels/ComplaintOfficerPanel.jsx';
import EmailSettingsPanel from './panels/EmailSettingsPanel.jsx';
import BookingHistoryPanel from './panels/BookingHistoryPanel.jsx';
import UserManagementPanel from './panels/UserManagementPanel.jsx';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import './Admin.css';

export default function Admin() {
  const navigate = useNavigate();
  const { user, logout: logoutUser } = useAuth();
  const { t, lang, setLang } = useLanguage();

  const [tab, setTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bookings, setBookings] = useState([]);
  const [bookingFilter, setBookingFilter] = useState('ALL');
  const [selectedAdminTicket, setSelectedAdminTicket] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [scheduleDocs, setScheduleDocs] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [messages, setMessages] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [lostItems, setLostItems] = useState([]);
  const [foundItems, setFoundItems] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [adminNotifications, setAdminNotifications] = useState([]);
  const [unreadAdminNotifs, setUnreadAdminNotifs] = useState(0);
  const [siteContent, setSiteContent] = useState(null);
  const [siteStats, setSiteStats] = useState(null);

  // Forms
  const [newRoute, setNewRoute] = useState({
    from: 'Hossana', from_am: 'ሆሳና', to: '', to_am: '',
    price: '', duration: '', distance: '', frequency: '', frequency_am: '',
    description_en: '', description_am: '', isPopular: true, image: '',
  });
  const [editingRouteId, setEditingRouteId] = useState(null);
  const [routeImage, setRouteImage] = useState(null);

  const [newSchedule, setNewSchedule] = useState({
    busId: '', from: 'Hossana', from_am: 'ሆሳና', to: '', to_am: '',
    departure: '', arrival: '', busType: 'Standard', price: '', status: 'Available', assignedDriverId: '',
  });
  const [newSchedDoc, setNewSchedDoc] = useState({
    title_en: '', title_am: '', description_en: '', description_am: '',
    category: 'Daily Schedule', effectiveDate: '',
  });
  const [schedDocFile, setSchedDocFile] = useState(null);

  const [newAnn, setNewAnn] = useState({
    title_en: '', title_am: '', date: '', body_en: '', body_am: '', image: '',
  });
  const [annImage, setAnnImage] = useState(null);

  // Hero Slide add state
  const [newSlide, setNewSlide] = useState({ url: '', caption_en: '', caption_am: '' });
  const [slideFile, setSlideFile] = useState(null);
  const [aboutImageFile, setAboutImageFile] = useState(null);

  // Reply Modal State (for Contact Messages & Complaints)
  const [replyModal, setReplyModal] = useState(null); // { kind: 'message' | 'complaint', item }
  const [replyText, setReplyText] = useState('');

  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const showSuccess = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const adminFetch = useCallback(async (path, options = {}) => {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${user?.token}`,
      },
    });
    if (!response.ok) {
      const body = await response.text();
      let message = body;
      try {
        message = JSON.parse(body).message || body;
      } catch {
        // keep text
      }
      const error = new Error(message || `Request failed with ${response.status}`);
      setLoadError(error.message);
      throw error;
    }
    return response;
  }, [user?.token]);

  const fetchAll = useCallback(async () => {
    if (!user?.token) return;
    setLoadError('');
    try {
      const [
        b, s, sDocs, r, a, m, c, l, f, u, nData, scData,
      ] = await Promise.all([
        adminFetch('/bookings').then((res) => res.json()),
        adminFetch('/schedules').then((res) => res.json()),
        adminFetch('/schedules/documents').then((res) => res.json()).catch(() => []),
        adminFetch('/routes').then((res) => res.json()),
        adminFetch('/announcements').then((res) => res.json()),
        adminFetch('/messages').then((res) => res.json()),
        adminFetch('/complaints').then((res) => res.json()),
        adminFetch('/lost-found/lost').then((res) => res.json()),
        adminFetch('/lost-found/admin/found').then((res) => res.json()),
        adminFetch('/auth/users').then((res) => res.json()).catch(() => []),
        adminFetch('/notifications/admin').then((res) => res.json()).catch(() => ({ notifications: [], unreadCount: 0 })),
        fetch(`${API_URL}/site-content`).then((res) => res.json()).catch(() => null),
      ]);

      setBookings(Array.isArray(b) ? b : []);
      setSchedules(Array.isArray(s) ? s : []);
      setScheduleDocs(Array.isArray(sDocs) ? sDocs : []);
      setRoutes(Array.isArray(r) ? r : []);
      setAnnouncements(Array.isArray(a) ? a : []);
      setMessages(Array.isArray(m) ? m : []);
      setComplaints(Array.isArray(c) ? c : []);
      setLostItems(Array.isArray(l) ? l : []);
      setFoundItems(Array.isArray(f) ? f : []);
      setUsersList(Array.isArray(u) ? u : []);
      setAdminNotifications(Array.isArray(nData?.notifications) ? nData.notifications : []);
      setUnreadAdminNotifs(Number(nData?.unreadCount || 0));
      if (scData?.content) setSiteContent(scData.content);
      if (scData?.stats) setSiteStats(scData.stats);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [adminFetch, user?.token]);

  useEffect(() => {
    if (!user || user.role !== 'Admin' || !user.token) {
      navigate('/admin-login', { replace: true });
      return;
    }
    fetchAll();
  }, [navigate, user, fetchAll]);

  const logout = () => {
    logoutUser();
    navigate('/');
  };

  const selectTab = (nextTab) => {
    setTab(nextTab);
    setMobileMenuOpen(false);
  };

  // Bookings (Admin views all tickets & monitors Chapa statuses; online tickets auto-confirm via Chapa)
  const approveBooking = async (id, status) => {
    try {
      const res = await adminFetch(`/bookings/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to update booking');
      showSuccess(`Booking updated to ${status} & user notified.`);
      fetchAll();
    } catch (err) {
      alert(err.message);
    }
  };

  // Routes (Add / Edit / Delete)
  const saveRoute = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let image = newRoute.image || '';
      if (routeImage) image = await uploadImage(routeImage);

      const payload = { ...newRoute, price: Number(newRoute.price), image };
      if (editingRouteId) {
        await adminFetch(`/routes/${editingRouteId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showSuccess('Route updated!');
      } else {
        await adminFetch('/routes', { method: 'POST', body: JSON.stringify(payload) });
        showSuccess('Route added!');
      }
      setEditingRouteId(null);
      setNewRoute({
        from: 'Hossana', from_am: 'ሆሳና', to: '', to_am: '',
        price: '', duration: '', distance: '', frequency: '', frequency_am: '',
        description_en: '', description_am: '', isPopular: true, image: '',
      });
      setRouteImage(null);
      e.target.reset();
      fetchAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEditRoute = (r) => {
    setEditingRouteId(r._id);
    setNewRoute({
      from: r.from || 'Hossana',
      from_am: r.from_am || 'ሆሳና',
      to: r.to || '',
      to_am: r.to_am || '',
      price: r.price || '',
      duration: r.duration || '',
      distance: r.distance || '',
      frequency: r.frequency || '',
      frequency_am: r.frequency_am || '',
      description_en: r.description_en || '',
      description_am: r.description_am || '',
      isPopular: r.isPopular !== false,
      image: r.image || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteRoute = async (id) => {
    if (window.confirm('Delete route?')) {
      await adminFetch(`/routes/${id}`, { method: 'DELETE' });
      fetchAll();
    }
  };

  // Schedules & Schedule Docs
  const addSchedule = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch('/schedules', {
        method: 'POST',
        body: JSON.stringify({ ...newSchedule, price: Number(newSchedule.price) }),
      });
      setNewSchedule({
        busId: '', from: 'Hossana', from_am: 'ሆሳና', to: '', to_am: '',
        departure: '', arrival: '', busType: 'Standard', price: '', status: 'Available', assignedDriverId: '',
      });
      showSuccess('Schedule added!');
      fetchAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateScheduleStatus = async (id, status) => {
    await adminFetch(`/schedules/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
    fetchAll();
  };

  const deleteSchedule = async (id) => {
    if (window.confirm('Delete schedule?')) {
      await adminFetch(`/schedules/${id}`, { method: 'DELETE' });
      fetchAll();
    }
  };

  const uploadScheduleDoc = async (e) => {
    e.preventDefault();
    if (!schedDocFile) {
      alert('Please choose an image, PDF, or document file.');
      return;
    }
    setSaving(true);
    try {
      const uploaded = await uploadDocument(schedDocFile);
      const mime = uploaded.mimeType || schedDocFile.type || '';
      const fileType = mime.startsWith('image/') ? 'image' : mime === 'application/pdf' ? 'pdf' : 'document';

      await adminFetch('/schedules/documents', {
        method: 'POST',
        body: JSON.stringify({
          ...newSchedDoc,
          fileUrl: uploaded.url,
          fileName: uploaded.fileName || schedDocFile.name,
          fileType,
          mimeType: mime,
        }),
      });
      setNewSchedDoc({ title_en: '', title_am: '', description_en: '', description_am: '', category: 'Daily Schedule', effectiveDate: '' });
      setSchedDocFile(null);
      e.target.reset();
      showSuccess('Schedule file uploaded & published!');
      fetchAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteScheduleDoc = async (id) => {
    if (window.confirm('Delete schedule document?')) {
      await adminFetch(`/schedules/documents/${id}`, { method: 'DELETE' });
      fetchAll();
    }
  };

  // Announcements
  const addAnnouncement = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let image = newAnn.image || '';
      if (annImage) image = await uploadImage(annImage);
      await adminFetch('/announcements', { method: 'POST', body: JSON.stringify({ ...newAnn, image }) });
      setNewAnn({ title_en: '', title_am: '', date: '', body_en: '', body_am: '', image: '' });
      setAnnImage(null);
      e.target.reset();
      showSuccess('Announcement posted & users notified!');
      fetchAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteAnnouncement = async (id) => {
    if (window.confirm('Delete announcement?')) {
      await adminFetch(`/announcements/${id}`, { method: 'DELETE' });
      fetchAll();
    }
  };

  // Site Content (Hero Slider, Hero Texts, About Page)
  const addHeroSlide = async () => {
    if (!siteContent) return;
    setSaving(true);
    try {
      let url = newSlide.url.trim();
      if (slideFile) url = await uploadImage(slideFile);
      if (!url) {
        alert('Provide an image file or image URL');
        return;
      }
      const updatedSlides = [...(siteContent.heroSlides || []), {
        url,
        caption_en: newSlide.caption_en,
        caption_am: newSlide.caption_am,
      }];
      const res = await adminFetch('/site-content', {
        method: 'PUT',
        body: JSON.stringify({ heroSlides: updatedSlides }),
      });
      const updated = await res.json();
      setSiteContent(updated);
      setNewSlide({ url: '', caption_en: '', caption_am: '' });
      setSlideFile(null);
      showSuccess('Hero slide added!');
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const removeHeroSlide = async (idx) => {
    const updatedSlides = (siteContent.heroSlides || []).filter((_, i) => i !== idx);
    const res = await adminFetch('/site-content', {
      method: 'PUT',
      body: JSON.stringify({ heroSlides: updatedSlides }),
    });
    setSiteContent(await res.json());
    showSuccess('Slide removed.');
  };

  const saveSiteContentForm = async (e) => {
    e.preventDefault();
    if (!siteContent) return;
    setSaving(true);
    try {
      let aboutImage = siteContent.aboutImage;
      if (aboutImageFile) aboutImage = await uploadImage(aboutImageFile);
      const res = await adminFetch('/site-content', {
        method: 'PUT',
        body: JSON.stringify({ ...siteContent, aboutImage }),
      });
      setSiteContent(await res.json());
      setAboutImageFile(null);
      showSuccess('Home & About content saved!');
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Reply modal submit (Contact message OR Complaint)
  const submitReply = async (e) => {
    e.preventDefault();
    if (!replyModal) return;
    setSaving(true);
    try {
      if (replyModal.kind === 'message') {
        await adminFetch(`/messages/${replyModal.item._id}/reply`, {
          method: 'PUT',
          body: JSON.stringify({ adminResponse: replyText, status: 'Replied' }),
        });
        showSuccess('Reply sent to user account & notification!');
      } else {
        await adminFetch(`/complaints/${replyModal.item._id}`, {
          method: 'PUT',
          body: JSON.stringify({ adminResponse: replyText }),
        });
        showSuccess('Complaint response sent & user notified!');
      }
      setReplyModal(null);
      setReplyText('');
      fetchAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Admin notifications actions
  const markAdminNotifRead = async (id, goTab) => {
    await adminFetch(`/notifications/${id}/read`, { method: 'PUT', body: JSON.stringify({}) });
    if (goTab) selectTab(goTab);
    fetchAll();
  };

  const markAllAdminNotifRead = async () => {
    await adminFetch('/notifications/read-all', { method: 'PUT', body: JSON.stringify({ scope: 'admin' }) });
    fetchAll();
  };

  const filteredBookings = bookings.filter((b) => {
    if (bookingFilter === 'ALL') return true;
    if (bookingFilter === 'Walk-in') return b.bookingType === 'Walk-in';
    return b.status === bookingFilter;
  });

  const filteredUsers = usersList.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return [u.name, u.email, u.role].filter(Boolean).some((v) => v.toLowerCase().includes(q));
  });

  return (
    <div className="admin-layout">
      {/* Mobile Admin Topbar */}
      <div className="admin-mobile-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src={LOGO_URL} alt="HZTMS Logo" className="admin-logo-img" />
          <b>{t('adminTitle')}</b>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="admin-lang-btn"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
          >
            🌐 {lang === 'en' ? 'አማ' : 'En'}
          </button>
          <button
            type="button"
            className="admin-notif-pill"
            onClick={() => selectTab('notifications')}
          >
            🔔 {unreadAdminNotifs}
          </button>
          <button
            type="button"
            className="admin-menu-toggle"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      <aside className={`admin-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="admin-side-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={LOGO_URL} alt="HZTMS Logo" className="admin-logo-img" />
            <h2>{t('adminTitle')}</h2>
          </div>
          <button
            type="button"
            className="admin-lang-btn"
            onClick={() => setLang(lang === 'en' ? 'am' : 'en')}
            title="Switch Language"
          >
            🌐 {lang === 'en' ? 'አማርኛ' : 'English'}
          </button>
        </div>

        <button type="button" className={tab === 'overview' ? 'active' : ''} onClick={() => selectTab('overview')}>
          📊 {t('tabOverview')}
        </button>
        <button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => selectTab('notifications')}>
          <span>🔔 {t('tabNotifications')}</span>
          {unreadAdminNotifs > 0 && <span className="side-badge">{unreadAdminNotifs}</span>}
        </button>
        <button type="button" className={tab === 'bookings' ? 'active' : ''} onClick={() => selectTab('bookings')}>
          🎫 {t('tabBookings')}
        </button>
        <button type="button" className={tab === 'bookingHistory' ? 'active' : ''} onClick={() => selectTab('bookingHistory')} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={16} /> {lang === 'am' ? 'የቦታ ማስያዣ ታሪክ እና መጠባበቂያ' : 'Booking History & Backups'}
        </button>
        <button type="button" className={tab === 'userManagement' ? 'active' : ''} onClick={() => selectTab('userManagement')} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={16} /> {lang === 'am' ? 'የተጠቃሚዎች አስተዳደር' : 'User Management'}
        </button>
        <button type="button" className={tab === 'routes' ? 'active' : ''} onClick={() => selectTab('routes')}>
          🗺️ {t('tabRoutes')}
        </button>
        <button type="button" className={tab === 'schedules' ? 'active' : ''} onClick={() => selectTab('schedules')}>
          📅 {t('tabSchedules')}
        </button>
        <button type="button" className={tab === 'announcements' ? 'active' : ''} onClick={() => selectTab('announcements')}>
          📢 {t('tabAnnouncements')}
        </button>
        <button type="button" className={tab === 'siteContent' ? 'active' : ''} onClick={() => selectTab('siteContent')}>
          🖼️ {t('tabSiteContent')}
        </button>
        <button type="button" className={tab === 'messages' ? 'active' : ''} onClick={() => selectTab('messages')}>
          ✉️ {t('tabMessages')}
        </button>
        <button type="button" className={tab === 'emailSettings' ? 'active' : ''} onClick={() => selectTab('emailSettings')}>
          📧 {lang === 'am' ? 'የGmail ቅንብሮች' : 'Gmail Settings'}
        </button>
        <button type="button" className={tab === 'profileHistory' ? 'active' : ''} onClick={() => selectTab('profileHistory')}>
          👤 {lang === 'am' ? 'መገለጫ እና ታሪክ' : 'Profile & History'}
        </button>

        <Link to="/walk-in" className="admin-walkin-link">
          🚶 {t('walkIn')} ↗
        </Link>

        <button type="button" className="logout-btn" onClick={logout}>
          🚪 {t('btnLogout')}
        </button>
      </aside>

      <main className="admin-content">
        {loadError && <div className="booking-error" role="alert">{loadError}</div>}
        {toastMsg && (
          <div className="admin-toast">✅ {toastMsg}</div>
        )}

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="admin-section">
            <h1>{lang === 'am' ? 'የHZTMS አጠቃላይ መቆጣጠሪያ' : 'HZTMS Control Center Overview'}</h1>
            <div className="kpi-grid">
              <div className="card kpi-card" onClick={() => selectTab('notifications')}>
                <span>🔔</span>
                <div>
                  <b>{unreadAdminNotifs}</b>
                  <small>{lang === 'am' ? 'ያልተነበቡ ማሳወቂያዎች' : 'Unread Notifications'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('bookings')}>
                <span>🎫</span>
                <div>
                  <b>{bookings.filter((b) => b.status === 'Pending').length} / {bookings.length}</b>
                  <small>{lang === 'am' ? 'በመጠባበቅ ላይ / ጠቅላላ ቦታ ማስያዝ' : 'Pending / Total Bookings'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('users')}>
                <span>👥</span>
                <div>
                  <b>{usersList.length}</b>
                  <small>{lang === 'am' ? 'የተመዘገቡ ተጠቃሚዎች' : 'Registered Users'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('routes')}>
                <span>🗺️</span>
                <div>
                  <b>{routes.length}</b>
                  <small>{lang === 'am' ? 'ንቁ መስመሮች' : 'Active Routes'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('schedules')}>
                <span>🚌</span>
                <div>
                  <b>{schedules.length} + {scheduleDocs.length}</b>
                  <small>{lang === 'am' ? 'መርሃ ግብሮች + ሰነዶች' : 'Schedules + Files'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('drivers')}>
                <span>🚌</span>
                <div>
                  <b>{usersList.filter((u) => u.role === 'Driver').length}</b>
                  <small>{lang === 'am' ? 'ሹፌሮች' : 'Drivers'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('ticketOfficers')}>
                <span>🎟️</span>
                <div>
                  <b>{usersList.filter((u) => u.role === 'TicketOfficer').length}</b>
                  <small>{lang === 'am' ? 'የቲኬት ኦፊሰሮች' : 'Ticket Officers'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('complaintsPanel')}>
                <span>📝</span>
                <div>
                  <b>{complaints.filter((c) => ['New', 'Pending', 'Escalated'].includes(c.status)).length}</b>
                  <small>{lang === 'am' ? 'ክፍት ቅሬታዎች' : 'Open / Escalated Complaints'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('messages')}>
                <span>✉️</span>
                <div>
                  <b>{messages.filter((m) => m.status === 'Unread').length}</b>
                  <small>{lang === 'am' ? 'አዲስ የመገናኛ መልእክቶች' : 'Unread Contact Messages'}</small>
                </div>
              </div>
              <div className="card kpi-card" onClick={() => selectTab('lostFoundPanel')}>
                <span>📦</span>
                <div>
                  <b>{lostItems.length} / {foundItems.length}</b>
                  <small>{lang === 'am' ? 'የጠፉ / የተገኙ እቃዎች' : 'Lost / Found Reports'}</small>
                </div>
              </div>
            </div>

            {siteStats && (
              <div className="card" style={{ padding: 24, marginTop: 24 }}>
                <h3 style={{ marginBottom: 10 }}>
                  {lang === 'am' ? 'የመነሻ ገጽ አውቶማቲክ የውሂብ ጎታ ስታቲስቲክስ' : 'Live Home Page Database Statistics'}
                </h3>
                <p className="muted" style={{ fontSize: 14 }}>
                  Trips & Schedules: <b>{siteStats.tripsCompleted}</b> · Passengers Served: <b>{siteStats.happyPassengers}</b> · Active Routes: <b>{siteStats.activeRoutes}</b> · Registered Passengers: <b>{siteStats.registeredUsers}</b>
                </p>
              </div>
            )}
          </div>
        )}

        {/* ADMIN NOTIFICATIONS TAB */}
        {tab === 'notifications' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <h1 style={{ marginBottom: 0 }}>🔔 {lang === 'am' ? 'የአስተዳዳሪ ማሳወቂያ ማዕከል' : 'Admin Notification Center'}</h1>
              {unreadAdminNotifs > 0 && (
                <button type="button" className="btn btn-outline" onClick={markAllAdminNotifRead}>
                  ✓ {lang === 'am' ? 'ሁሉንም እንደተነበበ ምልክት አድርግ' : 'Mark All Read'}
                </button>
              )}
            </div>

            {adminNotifications.length === 0 ? (
              <div className="card" style={{ padding: 36, textAlign: 'center' }}>
                <p className="muted">{t('noData')}</p>
              </div>
            ) : (
              <div className="admin-notif-list">
                {adminNotifications.map((n) => (
                  <div key={n._id} className={`card admin-notif-item ${n.isRead ? 'read' : 'unread'}`}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                        <span className="chip">{n.type}</span>
                        {!n.isRead && <span className="st Pending">NEW</span>}
                        <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
                      </div>
                      <b>{lang === 'am' && n.title_am ? n.title_am : n.title_en}</b>
                      <p className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>
                        {lang === 'am' && n.message_am ? n.message_am : n.message_en}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {n.adminTab && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '7px 14px', fontSize: 12 }}
                          onClick={() => markAdminNotifRead(n._id, n.adminTab)}
                        >
                          {lang === 'am' ? 'ክፈት →' : 'Open →'}
                        </button>
                      )}
                      {!n.isRead && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '7px 12px', fontSize: 12 }}
                          onClick={() => markAdminNotifRead(n._id)}
                        >
                          {lang === 'am' ? 'ተነቧል' : 'Mark Read'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* BOOKINGS TAB */}
        {tab === 'bookings' && (
          <div className="admin-section">
            <h1>{t('manageBookings')}</h1>
            <div className="admin-filter-row">
              {['ALL', 'Pending', 'Confirmed', 'Cancelled', 'Walk-in'].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`btn ${bookingFilter === f ? 'btn-primary' : 'btn-outline'}`}
                  style={{ padding: '7px 14px', fontSize: 13 }}
                  onClick={() => setBookingFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="tw card" style={{ padding: 0 }}>
              <table>
                <thead>
                  <tr>
                    <th>{t('colTicket')}</th>
                    <th>{t('colPassenger')}</th>
                    <th>{t('colRoute')}</th>
                    <th>Seats / Type</th>
                    <th>{t('colStatus')}</th>
                    <th>{t('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.length === 0 ? (
                    <tr><td colSpan="6">{t('noData')}</td></tr>
                  ) : (
                    filteredBookings.map((b) => (
                      <tr key={b._id}>
                        <td>
                          <b>{b.ticketCode || b.paymentReference || 'Pending Pay'}</b>
                          <br />
                          <small className="muted">ID: {String(b._id).slice(-6).toUpperCase()} · {b.travelDate || new Date(b.createdAt).toLocaleDateString()}</small>
                        </td>
                        <td>
                          {b.passengerName}
                          <br />
                          <small className="muted">{b.phone} · {b.userEmail}</small>
                        </td>
                        <td>
                          {b.scheduleId ? `${b.scheduleId.from || 'Hossana'} → ${b.scheduleId.to}` : 'N/A'}
                          <br />
                          <small className="muted">{b.scheduleId?.busId} ({b.scheduleId?.departure})</small>
                        </td>
                        <td>
                          {b.seatLabels?.length ? b.seatLabels.join(', ') : `${b.seats} seat(s)`}
                          <br />
                          <small className="chip">{b.bookingType || 'Online'} · {b.paymentMethod || 'Telebirr'}</small>
                        </td>
                        <td>
                          <span className={`st ${b.status}`}>{b.status}</span>
                          <div style={{ marginTop: 4 }}>
                            <span className={`st ${b.paymentStatus === 'Paid' ? 'Confirmed' : b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled' ? 'Cancelled' : 'Pending'}`} style={{ fontSize: 11 }}>
                              {b.paymentStatus === 'Paid' ? 'PAID' : String(b.paymentStatus || 'UNPAID').toUpperCase()}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                            {b.ticketCode && (
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '6px 12px', fontSize: '12px' }}
                                onClick={() => setSelectedAdminTicket(b)}
                              >
                                🎫 View Ticket
                              </button>
                            )}
                            {b.status !== 'Cancelled' && (
                              <button
                                type="button"
                                className="btn btn-outline"
                                style={{ padding: '6px 12px', fontSize: '12px' }}
                                onClick={() => approveBooking(b._id, 'Cancelled')}
                              >
                                {t('btnReject')}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REGISTERED USERS TAB */}
        {tab === 'users' && (
          <div className="admin-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <h1 style={{ marginBottom: 0 }}>👥 {t('tabUsers')} ({usersList.length})</h1>
              <input
                className="field"
                style={{ maxWidth: 280, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)' }}
                placeholder={lang === 'am' ? 'ተጠቃሚ ፈልግ...' : 'Search by name, email, role...'}
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>

            <div className="tw card" style={{ padding: 0 }}>
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>{t('colEmail')}</th>
                    <th>Role</th>
                    <th>Bookings</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.length === 0 ? (
                    <tr><td colSpan="5">{t('noData')}</td></tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u._id}>
                        <td><b>{u.name}</b></td>
                        <td>{u.email}</td>
                        <td>
                          <select
                            className="field"
                            style={{ padding: '6px 10px', fontSize: 12, width: 150 }}
                            value={u.role}
                            onChange={async (e) => {
                              await adminFetch(`/auth/users/${u._id}/role`, {
                                method: 'PUT',
                                body: JSON.stringify({ role: e.target.value }),
                              });
                              showSuccess('User role updated');
                              fetchAll();
                            }}
                          >
                            <option value="Passenger">Passenger</option>
                            <option value="Driver">Driver</option>
                            <option value="TicketOfficer">TicketOfficer</option>
                            <option value="LostFoundOfficer">LostFoundOfficer</option>
                            <option value="Admin">Admin</option>
                          </select>
                        </td>
                        <td><b>{u.bookingsCount || 0}</b></td>
                        <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ROUTES TAB (BILINGUAL + EDIT + DISTANCE + POPULAR) */}
        {tab === 'routes' && (
          <div className="admin-section">
            <h1>{t('manageRoutes')}</h1>
            <form onSubmit={saveRoute} className="admin-form register-form">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="form-section-title" style={{ marginBottom: 0, borderBottom: 0 }}>
                  {editingRouteId ? 'Edit Route (English & አማርኛ)' : 'Add Route (English & አማርኛ)'}
                </h3>
                {editingRouteId && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ width: 'auto', padding: '6px 14px' }}
                    onClick={() => {
                      setEditingRouteId(null);
                      setNewRoute({
                        from: 'Hossana', from_am: 'ሆሳና', to: '', to_am: '',
                        price: '', duration: '', distance: '', frequency: '', frequency_am: '',
                        description_en: '', description_am: '', isPopular: true, image: '',
                      });
                    }}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="form-grid">
                <div className="input-group">
                  <label>From (English)</label>
                  <input className="field" placeholder="e.g. Hossana" value={newRoute.from} onChange={(e) => setNewRoute({ ...newRoute, from: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>From (Amharic / አማርኛ)</label>
                  <input className="field" placeholder="e.g. ሆሳና" value={newRoute.from_am || ''} onChange={(e) => setNewRoute({ ...newRoute, from_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>To (English)</label>
                  <input className="field" placeholder="e.g. Addis Ababa" value={newRoute.to} onChange={(e) => setNewRoute({ ...newRoute, to: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>To (Amharic / አማርኛ)</label>
                  <input className="field" placeholder="e.g. አዲስ አበባ" value={newRoute.to_am || ''} onChange={(e) => setNewRoute({ ...newRoute, to_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Price (ETB)</label>
                  <input className="field" type="number" placeholder="e.g. 450" value={newRoute.price} onChange={(e) => setNewRoute({ ...newRoute, price: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Duration</label>
                  <input className="field" placeholder="e.g. 4h 30m" value={newRoute.duration} onChange={(e) => setNewRoute({ ...newRoute, duration: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Distance (e.g. 232 km)</label>
                  <input className="field" placeholder="e.g. 232 km" value={newRoute.distance || ''} onChange={(e) => setNewRoute({ ...newRoute, distance: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Frequency (English)</label>
                  <input className="field" placeholder="e.g. Every 3 hours" value={newRoute.frequency} onChange={(e) => setNewRoute({ ...newRoute, frequency: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Frequency (Amharic / አማርኛ)</label>
                  <input className="field" placeholder="e.g. በየ3 ሰዓቱ" value={newRoute.frequency_am || ''} onChange={(e) => setNewRoute({ ...newRoute, frequency_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Popular Route?</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, textTransform: 'none', paddingTop: 10 }}>
                    <input
                      type="checkbox"
                      checked={newRoute.isPopular !== false}
                      onChange={(e) => setNewRoute({ ...newRoute, isPopular: e.target.checked })}
                    />
                    Show on Home Popular Routes
                  </label>
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Description / Card Text (English)</label>
                  <textarea className="field" rows="2" placeholder="Route highlights shown on Popular Routes & Routes page..." value={newRoute.description_en || ''} onChange={(e) => setNewRoute({ ...newRoute, description_en: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Description / Card Text (Amharic / አማርኛ)</label>
                  <textarea className="field" rows="2" placeholder="የመንገዱ መግለጫ በአማርኛ..." value={newRoute.description_am || ''} onChange={(e) => setNewRoute({ ...newRoute, description_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Upload Route Image</label>
                  <input className="field" type="file" accept="image/*" onChange={(e) => setRouteImage(e.target.files?.[0] || null)} />
                </div>
                <div className="input-group">
                  <label>Or Image URL</label>
                  <input className="field" placeholder="https://..." value={newRoute.image || ''} onChange={(e) => setNewRoute({ ...newRoute, image: e.target.value })} />
                </div>
              </div>

              <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingRouteId ? 'Update Route' : t('addRouteBtn')}
              </button>
            </form>

            <div className="tw card" style={{ padding: 0 }}>
              <table>
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>{t('colFrom')}</th>
                    <th>{t('colTo')}</th>
                    <th>{t('colPrice')}</th>
                    <th>{t('colDur')} / Distance</th>
                    <th>{t('colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {routes.map((r) => (
                    <tr key={r._id}>
                      <td>{r.image ? <img src={resolveImageUrl(r.image)} alt="" className="admin-thumb" /> : '—'}</td>
                      <td>{r.from || 'Hossana'} ({r.from_am || 'ሆሳና'})</td>
                      <td>
                        {r.to} ({r.to_am || '-'})
                        {r.isPopular !== false && <span className="chip" style={{ marginLeft: 6 }}>Popular</span>}
                      </td>
                      <td>ETB {r.price}</td>
                      <td>{r.duration} {r.distance ? `· ${r.distance}` : ''}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => startEditRoute(r)}>Edit</button>
                          <button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => deleteRoute(r._id)}>{t('btnDelete')}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SCHEDULES & UPLOADED SCHEDULE DOCUMENTS TAB */}
        {tab === 'schedules' && (
          <div className="admin-section">
            <h1>{t('manageSchedules')}</h1>

            <form onSubmit={addSchedule} className="admin-form register-form">
              <h3 className="form-section-title">Structured Bus Schedule (English & አማርኛ)</h3>
              <div className="form-grid">
                <div className="input-group">
                  <label>Bus ID</label>
                  <input className="field" placeholder="e.g. HZ-123" value={newSchedule.busId} onChange={(e) => setNewSchedule({ ...newSchedule, busId: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Bus Type</label>
                  <select className="field" value={newSchedule.busType} onChange={(e) => setNewSchedule({ ...newSchedule, busType: e.target.value })}>
                    <option value="Standard">Standard</option>
                    <option value="Express">Express</option>
                    <option value="VIP">VIP</option>
                    <option value="Minibus">Minibus</option>
                  </select>
                </div>
                <div className="input-group">
                  <label>From (English)</label>
                  <input className="field" value={newSchedule.from} onChange={(e) => setNewSchedule({ ...newSchedule, from: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>From (Amharic / አማርኛ)</label>
                  <input className="field" value={newSchedule.from_am || ''} onChange={(e) => setNewSchedule({ ...newSchedule, from_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>To (English)</label>
                  <input className="field" placeholder="e.g. Addis Ababa" value={newSchedule.to} onChange={(e) => setNewSchedule({ ...newSchedule, to: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>To (Amharic / አማርኛ)</label>
                  <input className="field" placeholder="e.g. አዲስ አበባ" value={newSchedule.to_am || ''} onChange={(e) => setNewSchedule({ ...newSchedule, to_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Departure Time</label>
                  <input className="field" placeholder="e.g. 06:00 AM" value={newSchedule.departure} onChange={(e) => setNewSchedule({ ...newSchedule, departure: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Arrival Time</label>
                  <input className="field" placeholder="e.g. 10:30 AM" value={newSchedule.arrival} onChange={(e) => setNewSchedule({ ...newSchedule, arrival: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Price (ETB)</label>
                  <input className="field" type="number" placeholder="450" value={newSchedule.price} onChange={(e) => setNewSchedule({ ...newSchedule, price: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Status</label>
                  <select className="field" value={newSchedule.status} onChange={(e) => setNewSchedule({ ...newSchedule, status: e.target.value })}>
                    <option value="Available">Available</option>
                    <option value="Boarding">Boarding</option>
                    <option value="Full">Full</option>
                  </select>
                </div>
                <div className="input-group">
                  <label>Assign Driver (Optional)</label>
                  <select className="field" value={newSchedule.assignedDriverId || ''} onChange={(e) => setNewSchedule({ ...newSchedule, assignedDriverId: e.target.value })}>
                    <option value="">-- Unassigned --</option>
                    {usersList.filter((u) => u.role === 'Driver' && u.status === 'Active').map((d) => (
                      <option key={d._id} value={d._id}>{d.name} ({d.phone})</option>
                    ))}
                  </select>
                </div>
              </div>
              <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
                {t('addScheduleBtn')}
              </button>
            </form>

            <div className="tw card" style={{ padding: 0, marginBottom: 32 }}>
              <table>
                <thead>
                  <tr><th>{t('colBus')}</th><th>{t('colRoute')}</th><th>{t('colDep')} – {t('colArr')}</th><th>{t('colFare')}</th><th>{t('colStatus')}</th><th>{t('colAction')}</th></tr>
                </thead>
                <tbody>
                  {schedules.map((s) => (
                    <tr key={s._id}>
                      <td><b>{s.busId}</b><br /><small className="muted">{s.busType || 'Standard'}</small></td>
                      <td>{s.from || 'Hossana'} ({s.from_am || 'ሆሳና'}) → {s.to} ({s.to_am || '-'})</td>
                      <td>{s.departure} – {s.arrival}</td>
                      <td>ETB {s.price}</td>
                      <td>
                        <select
                          className="field"
                          style={{ padding: '6px', fontSize: 12, width: 120 }}
                          value={s.status || 'Available'}
                          onChange={(e) => updateScheduleStatus(s._id, e.target.value)}
                        >
                          <option value="Available">Available</option>
                          <option value="Boarding">Boarding</option>
                          <option value="Full">Full</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => deleteSchedule(s._id)}>
                          {t('btnDelete')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* UPLOAD SCHEDULE FILES (IMAGES, PDF, DOCS) */}
            <form onSubmit={uploadScheduleDoc} className="admin-form register-form">
              <h3 className="form-section-title">Upload Schedule File (Image, PDF, Word, Excel, CSV)</h3>
              <div className="form-grid">
                <div className="input-group">
                  <label>Document Title (English)</label>
                  <input className="field" placeholder="e.g. Weekly Express Timetable" value={newSchedDoc.title_en} onChange={(e) => setNewSchedDoc({ ...newSchedDoc, title_en: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Document Title (Amharic / አማርኛ)</label>
                  <input className="field" placeholder="e.g. ሳምንታዊ የጉዞ መርሃ ግብር" value={newSchedDoc.title_am} onChange={(e) => setNewSchedDoc({ ...newSchedDoc, title_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Category</label>
                  <select className="field" value={newSchedDoc.category} onChange={(e) => setNewSchedDoc({ ...newSchedDoc, category: e.target.value })}>
                    <option value="Daily Schedule">Daily Schedule</option>
                    <option value="Holiday Schedule">Holiday Schedule</option>
                    <option value="Express Timetable">Express Timetable</option>
                    <option value="Route Tariff Sheet">Route Tariff Sheet</option>
                  </select>
                </div>
                <div className="input-group">
                  <label>Effective Date</label>
                  <input className="field" type="date" value={newSchedDoc.effectiveDate} onChange={(e) => setNewSchedDoc({ ...newSchedDoc, effectiveDate: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Description (English)</label>
                  <textarea className="field" rows="2" value={newSchedDoc.description_en} onChange={(e) => setNewSchedDoc({ ...newSchedDoc, description_en: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Description (Amharic / አማርኛ)</label>
                  <textarea className="field" rows="2" value={newSchedDoc.description_am} onChange={(e) => setNewSchedDoc({ ...newSchedDoc, description_am: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Schedule File (Image, PDF, DOCX, XLSX, CSV)</label>
                  <input
                    className="field"
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    onChange={(e) => setSchedDocFile(e.target.files?.[0] || null)}
                    required
                  />
                </div>
              </div>
              <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
                {saving ? 'Uploading...' : '+ Upload Official Schedule File'}
              </button>
            </form>

            <div className="tw card" style={{ padding: 0 }}>
              <table>
                <thead><tr><th>Type</th><th>Title</th><th>Category</th><th>File</th><th>{t('colAction')}</th></tr></thead>
                <tbody>
                  {scheduleDocs.length === 0 ? (
                    <tr><td colSpan="5">{t('noData')}</td></tr>
                  ) : (
                    scheduleDocs.map((d) => (
                      <tr key={d._id}>
                        <td><span className="chip">{d.fileType.toUpperCase()}</span></td>
                        <td><b>{d.title_en}</b><br /><small className="muted">{d.title_am}</small></td>
                        <td>{d.category}</td>
                        <td><a href={resolveImageUrl(d.fileUrl)} target="_blank" rel="noreferrer">{d.fileName}</a></td>
                        <td>
                          <button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => deleteScheduleDoc(d._id)}>
                            {t('btnDelete')}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ANNOUNCEMENTS TAB */}
        {tab === 'announcements' && (
          <div className="admin-section">
            <h1>{t('manageAnn')}</h1>
            <form onSubmit={addAnnouncement} className="admin-form register-form">
              <h3 className="form-section-title">Announcement Details (English & አማርኛ)</h3>
              <div className="form-grid">
                <div className="input-group">
                  <label>Title (English)</label>
                  <input className="field" placeholder="e.g. Holiday Schedule" value={newAnn.title_en} onChange={(e) => setNewAnn({ ...newAnn, title_en: e.target.value })} required />
                </div>
                <div className="input-group">
                  <label>Title (Amharic / አማርኛ)</label>
                  <input className="field" placeholder="e.g. የበዓል መርሃ ግብር" value={newAnn.title_am || ''} onChange={(e) => setNewAnn({ ...newAnn, title_am: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Date</label>
                  <input className="field" placeholder="e.g. Nov 10, 2026" value={newAnn.date} onChange={(e) => setNewAnn({ ...newAnn, date: e.target.value })} required />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Body (English)</label>
                  <textarea className="field" rows="3" value={newAnn.body_en} onChange={(e) => setNewAnn({ ...newAnn, body_en: e.target.value })} required />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Body (Amharic / አማርኛ)</label>
                  <textarea className="field" rows="3" value={newAnn.body_am || ''} onChange={(e) => setNewAnn({ ...newAnn, body_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Upload Announcement Image</label>
                  <input className="field" type="file" accept="image/*" onChange={(e) => setAnnImage(e.target.files?.[0] || null)} />
                </div>
                <div className="input-group">
                  <label>Or Image URL</label>
                  <input className="field" placeholder="https://..." value={newAnn.image || ''} onChange={(e) => setNewAnn({ ...newAnn, image: e.target.value })} />
                </div>
              </div>
              <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
                {saving ? 'Saving...' : t('addAnnBtn')}
              </button>
            </form>

            <div className="tw card" style={{ padding: 0 }}>
              <table>
                <thead><tr><th>Image</th><th>{t('colTitle')}</th><th>{t('colDate')}</th><th>{t('colAction')}</th></tr></thead>
                <tbody>
                  {announcements.map((a) => (
                    <tr key={a._id}>
                      <td>{a.image ? <img src={resolveImageUrl(a.image)} alt="" className="admin-thumb" /> : '—'}</td>
                      <td><b>{a.title_en || a.title}</b><br /><small className="muted">{a.title_am}</small></td>
                      <td>{a.date}</td>
                      <td><button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => deleteAnnouncement(a._id)}>{t('btnDelete')}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* HERO & ABOUT CMS TAB */}
        {tab === 'siteContent' && siteContent && (
          <div className="admin-section">
            <h1>🖼️ Home Hero & About Content Manager</h1>

            {/* Hero Slider Images */}
            <div className="card register-form" style={{ marginBottom: 28 }}>
              <h3 className="form-section-title">Home Page Hero Slider Images</h3>
              <div className="slide-preview-grid">
                {(siteContent.heroSlides || []).map((slide, idx) => (
                  <div key={idx} className="slide-preview-item">
                    <img src={resolveImageUrl(slide.url)} alt={slide.caption_en || `Slide ${idx + 1}`} />
                    <div className="slide-preview-meta">
                      <b>{slide.caption_en || `Slide ${idx + 1}`}</b>
                      <small className="muted">{slide.caption_am}</small>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '4px 10px', fontSize: 11, marginTop: 6 }}
                        onClick={() => removeHeroSlide(idx)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="form-grid" style={{ marginTop: 18 }}>
                <div className="input-group">
                  <label>Upload New Slide Image</label>
                  <input className="field" type="file" accept="image/*" onChange={(e) => setSlideFile(e.target.files?.[0] || null)} />
                </div>
                <div className="input-group">
                  <label>Or Slide Image URL</label>
                  <input className="field" placeholder="https://..." value={newSlide.url} onChange={(e) => setNewSlide({ ...newSlide, url: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Caption (English)</label>
                  <input className="field" value={newSlide.caption_en} onChange={(e) => setNewSlide({ ...newSlide, caption_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Caption (Amharic / አማርኛ)</label>
                  <input className="field" value={newSlide.caption_am} onChange={(e) => setNewSlide({ ...newSlide, caption_am: e.target.value })} />
                </div>
              </div>
              <button type="button" className="btn btn-primary submit-btn" onClick={addHeroSlide} disabled={saving}>
                + Add Hero Slide Photo
              </button>
            </div>

            {/* Hero Texts & About Page Texts */}
            <form onSubmit={saveSiteContentForm} className="admin-form register-form">
              <h3 className="form-section-title">Home Page Hero Texts (English & አማርኛ)</h3>
              <div className="form-grid">
                <div className="input-group">
                  <label>Hero Badge (EN)</label>
                  <input className="field" value={siteContent.heroBadge_en || ''} onChange={(e) => setSiteContent({ ...siteContent, heroBadge_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Hero Badge (AM)</label>
                  <input className="field" value={siteContent.heroBadge_am || ''} onChange={(e) => setSiteContent({ ...siteContent, heroBadge_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Hero Title Line 1 (EN)</label>
                  <input className="field" value={siteContent.heroTitle1_en || ''} onChange={(e) => setSiteContent({ ...siteContent, heroTitle1_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Hero Title Line 1 (AM)</label>
                  <input className="field" value={siteContent.heroTitle1_am || ''} onChange={(e) => setSiteContent({ ...siteContent, heroTitle1_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Hero Title Line 2 (EN)</label>
                  <input className="field" value={siteContent.heroTitle2_en || ''} onChange={(e) => setSiteContent({ ...siteContent, heroTitle2_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Hero Title Line 2 (AM)</label>
                  <input className="field" value={siteContent.heroTitle2_am || ''} onChange={(e) => setSiteContent({ ...siteContent, heroTitle2_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Highlighted Word (EN)</label>
                  <input className="field" value={siteContent.heroTitleHighlight_en || ''} onChange={(e) => setSiteContent({ ...siteContent, heroTitleHighlight_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Highlighted Word (AM)</label>
                  <input className="field" value={siteContent.heroTitleHighlight_am || ''} onChange={(e) => setSiteContent({ ...siteContent, heroTitleHighlight_am: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Hero Subtitle (EN)</label>
                  <textarea className="field" rows="2" value={siteContent.heroSub_en || ''} onChange={(e) => setSiteContent({ ...siteContent, heroSub_en: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Hero Subtitle (AM)</label>
                  <textarea className="field" rows="2" value={siteContent.heroSub_am || ''} onChange={(e) => setSiteContent({ ...siteContent, heroSub_am: e.target.value })} />
                </div>
              </div>

              <h3 className="form-section-title" style={{ marginTop: 14 }}>About Page & Company Info (English & አማርኛ)</h3>
              <div className="form-grid">
                <div className="input-group">
                  <label>About Title (EN)</label>
                  <input className="field" value={siteContent.aboutTitle_en || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutTitle_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>About Title (AM)</label>
                  <input className="field" value={siteContent.aboutTitle_am || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutTitle_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>About Subtitle (EN)</label>
                  <input className="field" value={siteContent.aboutSub_en || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutSub_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>About Subtitle (AM)</label>
                  <input className="field" value={siteContent.aboutSub_am || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutSub_am: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>About Paragraph 1 (EN)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutBody1_en || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutBody1_en: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>About Paragraph 1 (AM)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutBody1_am || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutBody1_am: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>About Paragraph 2 (EN)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutBody2_en || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutBody2_en: e.target.value })} />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label>About Paragraph 2 (AM)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutBody2_am || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutBody2_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Mission (EN)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutMission_en || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutMission_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Mission (AM)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutMission_am || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutMission_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Vision (EN)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutVision_en || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutVision_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Vision (AM)</label>
                  <textarea className="field" rows="2" value={siteContent.aboutVision_am || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutVision_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Terminal Phone</label>
                  <input className="field" value={siteContent.terminalPhone || ''} onChange={(e) => setSiteContent({ ...siteContent, terminalPhone: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Terminal Email</label>
                  <input className="field" value={siteContent.terminalEmail || ''} onChange={(e) => setSiteContent({ ...siteContent, terminalEmail: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Operating Hours (EN)</label>
                  <input className="field" value={siteContent.operatingHours_en || ''} onChange={(e) => setSiteContent({ ...siteContent, operatingHours_en: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Operating Hours (AM)</label>
                  <input className="field" value={siteContent.operatingHours_am || ''} onChange={(e) => setSiteContent({ ...siteContent, operatingHours_am: e.target.value })} />
                </div>
                <div className="input-group">
                  <label>Upload About Page Image</label>
                  <input className="field" type="file" accept="image/*" onChange={(e) => setAboutImageFile(e.target.files?.[0] || null)} />
                </div>
                <div className="input-group">
                  <label>Or About Image URL</label>
                  <input className="field" value={siteContent.aboutImage || ''} onChange={(e) => setSiteContent({ ...siteContent, aboutImage: e.target.value })} />
                </div>
              </div>

              <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Home & About Content'}
              </button>
            </form>
          </div>
        )}

        {/* MESSAGES TAB (WITH REPLY TO USER ACCOUNT) */}
        {tab === 'messages' && (
          <div className="admin-section">
            <h1>{t('manageMsg')}</h1>
            <div className="tw card" style={{ padding: 0 }}>
              <table>
                <thead>
                  <tr><th>{t('colFrom')}</th><th>{t('colEmail')}</th><th>{t('colMsg')}</th><th>Status</th><th>{t('colAction')}</th></tr>
                </thead>
                <tbody>
                  {messages.length === 0 ? (
                    <tr><td colSpan="5">{t('noData')}</td></tr>
                  ) : (
                    messages.map((m) => (
                      <tr key={m._id}>
                        <td><b>{m.name}</b><br /><small className="muted">{m.phone}</small></td>
                        <td>{m.email}</td>
                        <td>
                          {m.subject && <div><b>{m.subject}</b></div>}
                          <div>{m.message}</div>
                          {m.adminResponse && (
                            <div className="admin-reply" style={{ marginTop: 6 }}>
                              <b>Reply:</b> {m.adminResponse}
                            </div>
                          )}
                        </td>
                        <td><span className={`st ${m.status === 'Replied' ? 'Confirmed' : 'Pending'}`}>{m.status || 'Unread'}</span></td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={() => {
                              setReplyModal({ kind: 'message', item: m });
                              setReplyText(m.adminResponse || '');
                            }}
                          >
                            Reply
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CENTRALIZED USER MANAGEMENT */}
        {tab === 'userManagement' && (
          <UserManagementPanel
            token={user?.token}
            currentUserId={user?._id}
            usersList={usersList}
            schedules={schedules}
            routes={routes}
            lostItems={lostItems}
            foundItems={foundItems}
            complaints={complaints}
            onRefresh={fetchAll}
            onNotify={showSuccess}
          />
        )}

        {/* BOOKING HISTORY & BACKUP MANAGEMENT */}
        {tab === 'bookingHistory' && (
          <BookingHistoryPanel token={user?.token} onNotify={showSuccess} />
        )}

        {/* DRIVER MANAGEMENT PANEL */}
        {tab === 'drivers' && (
          <DriverManagementPanel
            token={user?.token}
            schedules={schedules}
            routes={routes}
            onNotify={showSuccess}
          />
        )}

        {/* TICKET OFFICER PANEL */}
        {tab === 'ticketOfficers' && (
          <TicketOfficerPanel
            token={user?.token}
            onNotify={showSuccess}
          />
        )}

        {/* LOST & FOUND OFFICER PANEL */}
        {(tab === 'lostFoundPanel' || tab === 'lostItems' || tab === 'foundItems') && (
          <LostFoundOfficerPanel
            token={user?.token}
            lostItems={lostItems}
            foundItems={foundItems}
            onRefresh={fetchAll}
            onNotify={showSuccess}
          />
        )}

        {/* COMPLAINT OFFICER & ADMIN COMPLAINT PANEL */}
        {(tab === 'complaintsPanel' || tab === 'complaints') && (
          <ComplaintOfficerPanel
            token={user?.token}
            complaints={complaints}
            onRefresh={fetchAll}
            onNotify={showSuccess}
          />
        )}

        {/* GMAIL / EMAIL DELIVERY SETTINGS */}
        {tab === 'emailSettings' && (
          <div className="admin-section">
            <h1>📧 {lang === 'am' ? 'የGmail እና የኢሜይል መላኪያ ቅንብሮች' : 'Gmail & Email Delivery Settings'}</h1>
            <EmailSettingsPanel token={user?.token} onNotify={showSuccess} />
          </div>
        )}

        {/* ADMIN PROFILE & ACTIVITY HISTORY */}
        {tab === 'profileHistory' && (
          <div className="admin-section">
            <h1>👤 {lang === 'am' ? 'የአስተዳዳሪ መገለጫ እና ታሪክ' : 'Admin Profile & Activity History'}</h1>
            <ProfileSettingsPanel />
          </div>
        )}
      </main>

      {/* Reply Modal */}
      <Modal open={!!replyModal} onClose={() => setReplyModal(null)}>
        <h3>
          {replyModal?.kind === 'message'
            ? `Reply to ${replyModal?.item?.name}`
            : `Respond to Complaint ${replyModal?.item?.complaintId}`}
        </h3>
        <p className="muted" style={{ margin: '8px 0 14px', fontSize: 13 }}>
          {replyModal?.kind === 'message' ? replyModal?.item?.message : replyModal?.item?.description}
        </p>
        <form onSubmit={submitReply} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <textarea
            className="field"
            rows="4"
            placeholder="Write response in English or አማርኛ..."
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            required
          />
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Sending...' : 'Send Reply to User Account'}
          </button>
        </form>
      </Modal>

      {/* Admin View Generated Ticket Modal */}
      <Modal open={!!selectedAdminTicket} onClose={() => setSelectedAdminTicket(null)}>
        {selectedAdminTicket && (
          <div style={{ textAlign: 'left' }}>
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 10,
                textAlign: 'center',
                fontWeight: 900,
                fontSize: 16,
                letterSpacing: '0.08em',
                marginBottom: 12,
                background: selectedAdminTicket.paymentStatus === 'Paid' ? '#16a34a' : '#dc2626',
                color: '#ffffff',
              }}
            >
              {selectedAdminTicket.paymentStatus === 'Paid' ? '✅ PAID' : '⚠️ UNPAID'}
            </div>
            <h3 style={{ marginBottom: 8 }}>🎫 Ticket Details</h3>
            <div style={{ border: '2px dashed var(--border)', borderRadius: 12, padding: 14, marginBottom: 14, lineHeight: 1.65 }}>
              <div><b>Ticket ID:</b> <code>{selectedAdminTicket.ticketCode}</code></div>
              <div><b>Booking ID:</b> <code>{selectedAdminTicket._id}</code></div>
              {selectedAdminTicket.paymentReference && (
                <div><b>Chapa Ref:</b> <code>{selectedAdminTicket.paymentReference}</code></div>
              )}
              <div><b>Passenger:</b> {selectedAdminTicket.passengerName} ({selectedAdminTicket.phone})</div>
              <div><b>Route:</b> {selectedAdminTicket.scheduleId ? `${selectedAdminTicket.scheduleId.from || 'Hossana'} → ${selectedAdminTicket.scheduleId.to}` : 'N/A'}</div>
              <div><b>Bus:</b> {selectedAdminTicket.scheduleId?.busId} · {selectedAdminTicket.scheduleId?.departure}</div>
              <div><b>Travel Date:</b> {selectedAdminTicket.travelDate}</div>
              <div><b>Seats:</b> {selectedAdminTicket.seatLabels?.length ? selectedAdminTicket.seatLabels.join(', ') : selectedAdminTicket.seats}</div>
              <div><b>Payment:</b> {selectedAdminTicket.paymentMethod} ({selectedAdminTicket.paymentStatus}) · ETB {selectedAdminTicket.totalPrice}</div>
              <div><b>Status:</b> {selectedAdminTicket.status}</div>
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center' }}>
                <QRCodeSVG
                  value={selectedAdminTicket.qrCodeData || `HZTMS|${selectedAdminTicket.ticketCode}|${selectedAdminTicket.transactionId || ''}|${selectedAdminTicket.passengerName}|${selectedAdminTicket.travelDate}`}
                  size={140}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>🖨️ Print</button>
              <button type="button" className="btn btn-outline" onClick={() => setSelectedAdminTicket(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
